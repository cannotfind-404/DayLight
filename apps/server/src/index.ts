import express, { type Request, type Response } from 'express';
import { CONTRACTS_VERSION } from '@daylight/contracts';

const PORT = Number(process.env.PORT) || 3001;

const app = express();
app.use(express.json());

app.get('/api/v1/health', (_req: Request, res: Response) => {
  res.json({ success: true, data: { status: 'ok' } });
});

app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: `Not found: ${req.method} ${req.path}` },
  });
});

app.listen(PORT, () => {
  console.log(`[daylight-server] listening on http://localhost:${PORT} (contracts v${CONTRACTS_VERSION})`);
});