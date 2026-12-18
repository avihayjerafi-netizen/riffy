# Riff Vision

Deploy the repository to Railway using Deploy from GitHub Repo. No environment variables are required. Railway supplies PORT automatically. In service Settings > Networking, generate a public domain or configure a custom domain.

Local development: Node.js 22+, run `npm start`, then open http://localhost:3000.

The existing HTML application is preserved in public/index.html. Local audio analysis is performed by the existing browser code. The /audio endpoint deliberately returns HTTP 501: YouTube/external audio backend is not implemented. No OpenAI API key is configured. Browser compatibility, model downloads, third-party licensing and production audio behavior must be verified before public launch.
