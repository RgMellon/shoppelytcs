import { createServer, type Server } from 'node:http';

export interface FakeCall {
  method: string;
  path: string;
  query: Record<string, string>;
  body: Record<string, unknown>;
}

export interface FakeAnswer {
  status?: number;
  body: Record<string, unknown>;
  delayMs?: number;
}

export function tokens(n: number, shopId = 55): FakeAnswer {
  return {
    body: {
      access_token: `access-${n}`,
      refresh_token: `refresh-${n}`,
      expire_in: 14400,
      shop_id_list: [shopId],
      error: '',
    },
  };
}

/** Stands in for partner.shopeemobile.com on the URL set in test/support/env.ts. */
export class FakeShopee {
  calls: FakeCall[] = [];
  answer: (call: FakeCall) => FakeAnswer = () => tokens(1);
  private server: Server;

  async start() {
    this.server = createServer((request, response) => {
      let raw = '';
      request.on('data', (chunk) => (raw += chunk));
      request.on('end', () => {
        const url = new URL(request.url!, 'http://fake');
        const call = {
          method: request.method!,
          path: url.pathname,
          query: Object.fromEntries(url.searchParams),
          body: raw ? (JSON.parse(raw) as Record<string, unknown>) : {},
        };
        this.calls.push(call);
        const { status = 200, body, delayMs = 0 } = this.answer(call);
        setTimeout(() => {
          response.writeHead(status, { 'content-type': 'application/json' });
          response.end(JSON.stringify(body));
        }, delayMs);
      });
    });
    await new Promise<void>((done) =>
      this.server.listen(4599, '127.0.0.1', done),
    );
  }

  stop() {
    this.server.closeAllConnections();
    return new Promise((done) => this.server.close(done));
  }
}
