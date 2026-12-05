# 🎄 Kerstquiz 2026 - Ho Ho Ho! 🎅

Een gezellige realtime kerstquiz voor teams, families of vrienden. Met audio-vragen, kick-functionaliteit, en genoeg kerstgeest om zelfs de Grinch te laten lachen!

## ✨ Features

- 🎯 **Realtime multiplayer** - Socket.io powered, geen refresh nodig
- 🎵 **Audio vragen** - "Last Christmas" automatisch geladen voor de presentator
- 👢 **Kick spelers** - Presentator kan ongeduldige deelnemers de deur uit sturen
- 💾 **Persistente sessies** - Per ongeluk refreshen? Geen probleem, je blijft gewoon meespelen!
- 🏆 **Scorebord** - Snelheid telt: hoe sneller je antwoordt, hoe meer punten
- 🎄 **Rondesysteem** - Mooie animaties bij ronde-start
- 😂 **Grappige feedback** - Insultende kerstteksten bij foute antwoorden
- 🔐 **Wachtwoord beveiliging** - Alleen de presentator heeft toegang tot het host-scherm

## 🚀 Quick Start

```bash
# Installeer dependencies
npm install

# Maak .env bestand aan
echo "PRESENTER_PASSWORD=kerst2026" > .env

# Start de server
npm start
```

Server draait op **http://localhost:3000**

## 🎮 Hoe te spelen

### Presentator (Host)
1. Ga naar `http://localhost:3000/presenter/`
2. Voer wachtwoord in (default: `kerst2026`)
3. Deel de QR-code of room code **KERST**
4. Klik "Start de quiz" als iedereen klaar is
5. Bij vraag 5: speel 10-15 seconden van "Last Christmas" af
6. Klik "Toon antwoord" en "Volgende vraag"

### Spelers
1. Scan QR-code of ga naar `http://localhost:3000/player/?room=KERST`
2. Voer teamnaam in
3. Wacht tot presentator start
4. Kies je antwoord (je ziet de vraag NIET, alleen opties - luister naar de presentator!)
5. Wacht op resultaten met grappige kerst-commentaren

## 📁 Project Structuur

```
ChristmasQuizApplication/
├── server.js                 # Entry point (25 regels!)
├── .env                      # Wachtwoord & config
├── package.json
├── public/
│   ├── last-christmas.mp3    # Audio voor vraag 5
│   ├── presenter/
│   │   └── index.html        # Host scherm met wachtwoord
│   └── player/
│       └── index.html        # Speler interface
└── src/
    ├── config/index.js       # Configuratie
    ├── questions/index.js    # Vragen & rondes
    ├── rooms/manager.js      # Room state management
    └── socket/
        ├── index.js          # Socket setup
        ├── presenter.js      # Presentator auth & rejoin
        ├── player.js         # Speler join & rejoin
        └── game.js           # Game logic (punten, rondes, reveal)
```

## ⚙️ Configuratie (.env)

```env
PRESENTER_PASSWORD=jouw-geheime-wachtwoord
PORT=3000
```

## 🎯 Punten Systeem

- **Juist antwoord**: 100 - 1000 punten (afhankelijk van snelheid)
- **Fout antwoord**: 0 punten
- **Te laat**: 0 punten + witty kerst-insult

## 🐛 Debugging

Open browser console + server logs voor:
- Player join/rejoin events
- Question timing & questionStart
- Points calculation per antwoord
- Leaderboard updates

## 🎁 Credits

Gemaakt met ❤️ en te veel kerstkoekjes voor Kerstmis 2026

---

**Veel plezier en mag de beste kerstexpert winnen! 🎄🏆**

*P.S. Als je alles fout hebt: geen zorgen, de Kerstman zet je wel op de "moeilijke" lijst. 🎅😉*