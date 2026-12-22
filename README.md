# Kerstquiz 2026

Een realtime kerstquiz voor familie, vrienden of teams. De presentator host de quiz op een groot scherm; spelers doen mee via hun telefoon.

- **Host (lokaal):** `http://localhost:3000/presenter/`
- **Speler (lokaal):** `http://localhost:3000/player/?room=KERST`
- **Online (Render):** `https://christmasquizapplication.onrender.com/presenter/`

## Kenmerken

- Elke speler krijgt een **unieke emoji** achter zijn naam.
- **Scores zijn alleen voor de presentator** te zien; spelers zien geen scores van zichzelf of anderen.
- **Refresh/herverbinding** hervat het spel op de plek waar het gebleven is (presentator én speler), inclusief huidige vraag/reveal/feud/stand.
- Roomcode is standaard `KERST`.

## Online hosten (Render)

1. Push de repo naar GitHub.
2. Render.com → **New Web Service** → koppel de repo.
3. **Build Command:** `npm install`
4. **Start Command:** `npm start`
5. Gebruik de gegenereerde URL als presentatorscherm.

> De spellstand staat in het geheugen. Refresh/reconnect hervat het spel, maar een volledige serverherstart of sleeptime wist de stand.

## Snel starten

```bash
npm install
echo "PRESENTER_PASSWORD=jouw-wachtwoord" > .env
npm start
```

De server draait op `http://localhost:3000`. De roomcode is standaard `KERST`.

## Spelen

**Presentator**

1. Open `/presenter/` en log in met het wachtwoord.
2. Deel de QR-code of de link met de spelers.
3. Start de quiz zodra iedereen in de lobby staat.
4. Per vraag: **Toon antwoord**, daarna **Volgende vraag**.

**Spelers**

1. Scan de QR-code of open de link, vul een naam of teamnaam in.
2. Wacht op de start van de presentator en beantwoord de vragen op de telefoon.

## Rondes

| # | Ronde | Type |
|---|-------|------|
| 1 | Kerstkennis | Meerkeuzevragen, met audio- en fotovragen |
| 2 | Wie zei dat? | Meerkeuze met een citaat dat bij de spelers groot wordt getoond |
| 3 | Fotoronde | Foto's, "welke foto is echt?" (Boven/Onder), "wie wordt vermist?", en open vragen die de presentator beoordeelt |
| 4 | Familie Feud | Antwoordopties per team; antwoord 1 = 60 pt, 2 = 50 pt, 3 = 40 pt, enz. |

Na de laatste ronde volgt een begeleide eindstand: de presentator drukt op **Onthul de eindstand** en dezelfde animatie start op het presentatorscherm en alle telefoons.

## Punten

- **Meerkeuze / open vraag:** het snelste juiste antwoord 50 pt, daarna 40 / 30 / 20 / 10 (stappen van 10, minimaal 10).
- **Familie Feud:** 60 / 50 / 40 / 30 / 20 / 10 pt per antwoord, toegekend aan het gekozen team.
- **Fout of geen antwoord:** 0 pt.

## Configuratie

`.env`:

```env
PRESENTER_PASSWORD=jouw-geheime-wachtwoord
PORT=3000
```

## Projectstructuur

```
server.js                  Web- en socketserver, serveert ronde-assets
public/
  presenter/index.html     Presentatorscherm
  player/index.html        Spelersscherm
src/
  config/index.js          Configuratie (.env)
  questions/
    csv.js                 CSV-parser
    index.js               Laadt en valideert alle rondes
    round-1-kerstkennis/   round.csv, questions.csv, assets/
    round-2-who-said-that/ round.csv, questions.csv
    round-3-fotoronde/     round.csv, questions.csv, assets/
    round-4-feud/          round.csv, questions.csv, assets/
  rooms/manager.js         Room- en spelersbeheer
  socket/
    index.js               Socket-events
    presenter.js           Login en herverbinden van de presentator
    player.js              Joinen en herverbinden van spelers
    game.js                Spelverloop, punten, onthullingen, eindstand
```

## Vragen toevoegen

Maak een map `src/questions/round-N-naam/` met:

- `round.csv` — `name,description,emoji`
- `questions.csv` — de vragen (kolommen hieronder)
- `assets/` — foto's en audio, verwezen via een `asset`-kolom

**Kolommen `questions.csv`**

| Kolom | Toelichting |
|-------|-------------|
| `question` | De vraag of het citaat |
| `asset` | Pad naar een foto of audio in `assets/` (optioneel) |
| `asset_left`, `asset_right` | Twee foto's voor een tweefoto-vraag (optioneel) |
| `answer_asset` | Extra foto die na het antwoord wordt getoond (optioneel) |
| `option_a` … `option_f` | Antwoordopties |
| `correct` | Juiste optie: `A`–`F` |
| `type` | `open` voor een open vraag |
| `open_answer` | Verwacht antwoord bij een open vraag |
| `time_limit` | Tijd in seconden (standaard 20) |

Herstart de server na het aanpassen van een CSV of `assets/`.
