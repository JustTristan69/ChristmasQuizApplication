# Kerstquiz

Kahoot-stijl kerstquiz. Presentator op één scherm, deelnemers via QR-code.

## Lokaal starten
```
npm install
npm start
```
Open http://localhost:3000/presenter/

## Online hosten (Render)
1. Push naar GitHub.
2. Render.com -> New Web Service -> koppel repo.
3. Build: `npm install`, Start: `npm start`.
4. Deel de gegenereerde URL.

## Lokaal toegankelijk maken voor familie (ngrok)
```
npx ngrok http 3000
```
Gebruik de https URL als presentatorscherm; QR-code wijst naar die URL.
