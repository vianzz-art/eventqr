import { httpServerHandler } from 'cloudflare:node';
import { app } from './src/server/app';

app.listen(3000);

export default httpServerHandler({
  port: 3000,
});
