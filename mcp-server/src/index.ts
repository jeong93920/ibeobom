// MCP 서버 시작. 표준 출력은 MCP 통신에 쓰이므로 기록은 console.error로만 남긴다.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { SITE_URL } from './config.ts';
import { createServer } from './server.ts';
import { createDb } from './session.ts';
import { supabaseStore } from './store.ts';

await createServer(supabaseStore(createDb()), SITE_URL).connect(new StdioServerTransport());
console.error('입어봄 MCP 서버가 준비됐어요.');
