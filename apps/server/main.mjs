// Start de lokale Knalfeest-server: `npm start` (PORT, HOST en MUZIEK_DIR optioneel).
import { createSpel } from './spelserver.mjs';

const { server } = await createSpel();
const port = Number(process.env.PORT ?? 3000), host = process.env.HOST ?? '0.0.0.0';
server.listen(port, host, () => console.log(`Knalfeest draait op http://localhost:${port}`));
