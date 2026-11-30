import { app } from './app.js';
import { env } from './config/env.js';

// stop early with a clear message if the secret is missing
void env.jwtSecret;

app.listen(env.port, (error) => {
  if (error) throw error;
  console.log(`Ayojon API running on http://localhost:${env.port}`);
});
