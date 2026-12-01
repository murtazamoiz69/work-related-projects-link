# Simi with A2UI: chat prototype (card C-225)

Today's member-app chat screen, with Simi able to send small interactive cards using
[A2UI](https://github.com/a2ui-project/a2ui) v1.0. Built 1 Dec 2026. Hosted on Netlify from the
`a2ui-chat` branch of this repo.

## Run locally

Put `NVIDIA_API_KEY=...` in `.env` (git-ignored), then run `python dev/local_server.py` (launch
config `a2ui-chat-prototype` in the NWS folder) and open http://localhost:8862. The local server
stands in for the Netlify edge function.

## Publish

Netlify site from this repo, branch `a2ui-chat`. Publish directory `site`, no build command. Under
Site configuration > Environment variables, set `NVIDIA_API_KEY`. Optional: `NIM_MODEL`, `NIM_BASE_URL`.
Every push to the branch redeploys.

## What's where

| File | What |
|---|---|
| `netlify/edge-functions/llm.js` | `/api/llm`: one NVIDIA NIM call. The only place the key is used. Model `nvidia/nemotron-3.5-super-vl-120b-a12b` (fastest of the NIM models tested, picks the right meal slot, reads photos). |
| `site/simi-engine.js` | Simi, running in the page: mock member data (a week of meals, today's plan, Day 12), her tools, the system prompt, the tool loop, and the A2UI v1.0 surface builders. |
| `site/a2ui-renderer.js` | The renderer: data model, JSON Pointer binding, List templates, catalog functions, actions back to Simi. |
| `site/chat.js`, `site/app.css` | The chat screen, mirrored from mobile-app `main` `96932c6` (app 1.0.30): ChatScreen, ChatMessageBubble, Button, SelectableOption pills, Card. |
| `site/kit/` | A copy of the Heal phone kit (`Work/heal-phone-kit/dist`, Pixel 8). Copy it again after a kit update. |
| `dev/local_server.py` | Local stand-in for the site and `/api/llm`. |

## How Simi uses A2UI

Simi never writes component JSON. She calls typed UI tools (`show_meal_card`, `show_choice`,
`show_same_session`, `show_chart`), at most one per reply, and the engine builds the surface. The
catalog is HEAL's own (`simi-chat` v1): basic-catalog names (Column, Row, Text, Card, List,
Button, Divider) plus ChoiceChips, Stepper, BarChart and DoneLabel, and catalog functions
(kcalRange, mealTotal, barTotal, barDetailTitle, barDetailBody). A tap is an A2UI `action`. It
shows as the member's message, like today's option buttons, and reaches Simi as that message plus
the action. Answered buttons turn into a tick and label (updateComponents). Data changes update the
card in place (updateDataModel).

Early tests with the model writing raw A2UI were unreliable (cards without children), which is why
it uses typed tools. When the model writes a tool call as text instead of calling it, the engine
spots it and runs the tool; an empty answer gets one retry.

The chat's state lives in the page, so a reload starts the day again. A photo goes to the model
once; later calls carry a note instead, so requests stay small.

## Layout rules for cards (so they sit evenly in the reply)

- A reply with a card takes the full Simi column (92%), so every card has the same width and the bubble doesn't resize while text streams.
- Rows are two fixed columns: what it is on the left (takes the space), figures on the right (never wrap).
- Chips: 2-4 options sit on an even grid (4 = 2 x 2); option buttons stack as one column, each as wide as the widest.
- Chart: one equal grid column per bar, one baseline, day and date on two fixed lines, the latest day picked, and a detail area sized for the busiest day so a tap never changes the card's height.

## Scenarios

P1 lunch reminder with buttons, M1 a meal with no meal named (slot chips), M2 change a portion
(steppers, Save portions), W1 same session? (Google Health over a played day), Q1 coffee in the
last 7 days (bar chart). The page's right column logs every A2UI envelope.

## Not real

Member data is made up. Nothing touches the dev backend or the AI engine. Photos go to the model
but weren't tested with a real food photo.
