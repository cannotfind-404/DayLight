import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import type { NextFunction, Request, Response } from 'express';
import { RequestGate } from './request-gate.js';
import { createGateMiddleware } from './middleware.js';

// 在指定时限内是否已 resolve；用于断言 acquire 在条件未满足前保持 pending
async function resolvesWithin(promise: Promise<unknown>, ms = 100): Promise<boolean> {
  return Promise.race([
    promise.then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ms)),
  ]);
}

class FakeRes extends EventEmitter {
  statusCode = 200;
  jsonBody: unknown;

  status(code: number): this {
    this.statusCode = code;
    return this;
  }

  json(body: unknown): this {
    this.jsonBody = body;
    return this;
  }
}

const fakeReq = (method: string): Request => ({ method } as unknown as Request);

describe('RequestGate', () => {
  it('idle 模式下放行读与写', () => {
    const gate = new RequestGate();
    expect(gate.current).toBe('idle');
    expect(gate.isBlocked('GET')).toBe(false);
    expect(gate.isBlocked('POST')).toBe(false);
    expect(gate.isBlocked('DELETE')).toBe(false);
  });

  it('exporting 模式下阻断写、放行读', async () => {
    const gate = new RequestGate();
    const release = await gate.acquire('exporting');
    expect(gate.isBlocked('POST')).toBe(true);
    expect(gate.isBlocked('PUT')).toBe(true);
    expect(gate.isBlocked('PATCH')).toBe(true);
    expect(gate.isBlocked('DELETE')).toBe(true);
    expect(gate.isBlocked('GET')).toBe(false);
    release();
    expect(gate.isBlocked('POST')).toBe(false);
  });

  it('importing 模式下阻断全部请求', async () => {
    const gate = new RequestGate();
    const release = await gate.acquire('importing');
    expect(gate.isBlocked('GET')).toBe(true);
    expect(gate.isBlocked('POST')).toBe(true);
    release();
    expect(gate.isBlocked('GET')).toBe(false);
  });

  it('exporting 等待在途写请求排空', async () => {
    const gate = new RequestGate();
    const release = gate.begin('POST');
    const p = gate.acquire('exporting');
    expect(await resolvesWithin(p)).toBe(false);
    release();
    expect(await resolvesWithin(p)).toBe(true);
  });

  it('importing 等待全部在途请求排空（含读）', async () => {
    const gate = new RequestGate();
    const release = gate.begin('GET');
    const p = gate.acquire('importing');
    expect(await resolvesWithin(p)).toBe(false);
    release();
    expect(await resolvesWithin(p)).toBe(true);
  });

  it('独占操作互斥：importing 等待 exporting 释放', async () => {
    const gate = new RequestGate();
    const releaseExport = await gate.acquire('exporting');
    const p = gate.acquire('importing');
    expect(await resolvesWithin(p)).toBe(false);
    releaseExport();
    expect(await resolvesWithin(p)).toBe(true);
  });

  it('acquire 释放函数幂等：重复调用不会提前影响其他 acquire', async () => {
    const gate = new RequestGate();
    const release = await gate.acquire('exporting');
    release();
    release(); // 二次释放应无副作用
    const p = gate.acquire('importing');
    expect(await resolvesWithin(p)).toBe(true);
  });

  it('begin 释放函数幂等：finish/close 重复扣减不会让计数为负', async () => {
    const gate = new RequestGate();
    const release = gate.begin('POST');
    release();
    release(); // 重复扣减若未防抖会把计数扣成负，导致 acquire 永远等不到排空
    const p = gate.acquire('importing');
    expect(await resolvesWithin(p)).toBe(true);
  });
});

describe('createGateMiddleware', () => {
  it('放行请求，且 finish 与 close 都触发时只扣减一次计数（at-most-once）', async () => {
    const gate = new RequestGate();
    const mw = createGateMiddleware(gate);
    const res = new FakeRes();
    const next = vi.fn();

    mw(fakeReq('POST'), res as unknown as Response, next as NextFunction);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.statusCode).toBe(200);

    res.emit('finish');
    res.emit('close');

    // 若 finish + close 各扣减一次，计数为负，acquire 将无法在时限内排空
    const p = gate.acquire('importing');
    expect(await resolvesWithin(p)).toBe(true);
  });

  it('importing 期间业务请求返回 503 且不进入在途计数', async () => {
    const gate = new RequestGate();
    const releaseImport = await gate.acquire('importing');
    const mw = createGateMiddleware(gate);
    const res = new FakeRes();
    const next = vi.fn();

    mw(fakeReq('GET'), res as unknown as Response, next as NextFunction);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(503);
    expect((res.jsonBody as { error?: { code?: string } })?.error?.code).toBe('SERVICE_UNAVAILABLE');

    releaseImport();
  });

  it('exporting 期间写请求返回 503、读请求放行', async () => {
    const gate = new RequestGate();
    const releaseExport = await gate.acquire('exporting');
    const mw = createGateMiddleware(gate);

    const blockedRes = new FakeRes();
    mw(fakeReq('POST'), blockedRes as unknown as Response, vi.fn() as NextFunction);
    expect(blockedRes.statusCode).toBe(503);

    const allowedRes = new FakeRes();
    const next = vi.fn();
    mw(fakeReq('GET'), allowedRes as unknown as Response, next as NextFunction);
    expect(next).toHaveBeenCalledTimes(1);
    expect(allowedRes.statusCode).toBe(200);

    releaseExport();
  });
});