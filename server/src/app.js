const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const { createApiRouter } = require('./routes/api');

function createApp(store) {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use('/api', createApiRouter(store));

  // Production single-service deploy (Render): serve the built React client
  // from client/dist when it exists, with an SPA fallback for client routes.
  // In local dev there is no dist build, so only the API is served and Vite
  // serves the frontend on its own port.
  const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
  const clientIndex = path.join(clientDist, 'index.html');
  if (fs.existsSync(clientIndex)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      return res.sendFile(clientIndex);
    });
  }

  app.use((req, res) => res.status(404).json({ error: 'Route not found' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server' });
  });
  return app;
}

module.exports = { createApp };
