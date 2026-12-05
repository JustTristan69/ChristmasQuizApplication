# Kerstquiz

Kahoot-stijl kerstquiz. Presentator op één scherm, deelnemers via QR-code.

## Lokaal starten
```
npm install
npm start
```
Open http://localhost:3000/presenter/

## Online hosten (Render — aanbevolen)
GitHub Pages is statisch en kan geen Node/Socket.IO server draaien, dus gebruik Render/Railway/Fly.io.

1. Push naar GitHub.
2. Render.com -> New Web Service -> koppel repo.
3. Build: `npm install`, Start: `npm start`.
4. Deel de gegenereerde URL (bijv. https://kerstquiz.onrender.com).

## GitHub Pages URL
Als je al op GitHub Pages staat, is dat alleen de statische frontend; multiplayer werkt niet. Host de server (Render) en wijs de frontend ernaar, of gebruik de Render-URL direct.

## Lokaal toegankelijk maken voor familie (ngrok)
```
npx ngrok http 3000
```
Gebruik de https URL als presentatorscherm; QR-code wijst naar die URL.
