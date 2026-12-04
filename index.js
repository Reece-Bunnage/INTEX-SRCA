// Starts the SR&C website. Run with `npm start` (or `npm run dev`).
//
// 1. Load settings (database login, keys) from the .env file into process.env.
require('dotenv').config();
// 2. Build the Express app: routes, security headers, views (see app.js).
const app = require('./app');

// 3. Listen on the port the host gives us (Elastic Beanstalk sets PORT),
//    or 3000 on a developer's computer.
const port = Number(process.env.PORT) || 3000;

app.listen(port, () => {
  console.log(`SRCA site running at http://localhost:${port}`);
});
