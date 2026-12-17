# Rung: project brief for Claude Code

Paste this whole file as your first message, or save it in an empty project folder and say: "Read Rung project brief.md and start with the first task."

## Who I am

- 23, professional developer, coding since I was 13. Mostly web apps and backends. **First mobile app.**
- Industrial and automation engineer. Also know cybersecurity, IT, physics and math.
- Based in Tunisia. I have both an Android phone and an iPhone.
- No team and no testers. It's just me and you.

## Goal

A small web game first, at zero cost. If it succeeds, move to mobile (Play Store, maybe App Store). Fun and a bit addictive, ideally useful. It doesn't need to be big.

**Constraints:** I can't pay publishing fees now, and I can't pay in USD from Tunisia.

## The idea

A puzzle game where you automate little machines. "Rung" is a working name, not checked for availability or trademarks.

- Each level is an animated machine with a job: garage door, traffic light, box sorter, elevator.
- You wire its sensors and motors with simplified ladder logic, press Run and watch.
- Wrong logic fails visibly and funnily (boxes pile up, the door hits the car). Fix one thing and retry.
- The simulator checks solutions automatically. Bonus score for fewer contacts.
- Free to play at first. Ads or a paid unlock only after people actually play it.
- Static site, with no server and no AI running costs.
- The animated machines are the point. It must feel like a game, not a PLC study tool.

## Proposed stack (open to challenge)

TypeScript web app, mobile-first layout that also works on desktop. Free static hosting (for example Cloudflare Pages or GitHub Pages) on the free subdomain, so no domain to buy. Capacitor could wrap it for mobile later. Keep the logic simulator as pure TypeScript, separate from rendering, with unit tests.

## First task: one playable level

Build the garage door level as a web app I can open on both phones. No store setup, accounts or payments yet.

Suggested design, adjust if you see something better:

- **Inputs:** remote button, door-open limit switch, door-closed limit switch, car-under-door sensor.
- **Outputs:** motor up, motor down.
- **Elements:** normally open and normally closed contacts, coils, series and parallel branches. Timers and latching coils can wait.
- **Goals, shown one at a time:** open on button press and stop at the top; close and stop at the bottom; never drive both directions at once; never close on the car.
- **Editor:** must be comfortable with a thumb on a small portrait screen. This is the biggest design risk.
- **Feedback:** animate the door and highlight which rungs are energized.

It passes if placing logic by touch feels easy and I want to retry after failing. If not, we change the idea or the editor before building more.

## What we know about the market (quick search, 16 December 2026)

Treat as a starting point, not proof.

- PLC simulators already exist on phones, mostly study tools: [PLC Ladder Logic Simulator 2](https://play.google.com/store/apps/details?id=com.DavidRwhite.PLCSim2) (4.8 rating, 292 reviews), [PLC AI](https://play.google.com/store/apps/details?id=com.StickyGames.PLCEmulatorProject) (includes Siemens and Allen-Bradley lessons).
- Factory puzzle games on computer: [Modulus](https://store.steampowered.com/app/2779120/Modulus_Factory_Automation/), [Kaizen](https://en.wikipedia.org/wiki/Kaizen:_A_Factory_Story).
- Logic-gate puzzles exist on phones, for example [Circuit Snap](https://apps.apple.com/us/app/circuit-snap/id6476235540), so plain AND/OR levels would not stand out.
- I found no phone game doing exactly this, but did not search thoroughly.
- Demand and likely earnings are unknown. Expect niche side income at best until downloads show otherwise.

## Money and publishing (recheck before relying on it)

Order of work:

1. Publish free and see whether strangers play and come back. Define the numbers for "successful" before launch.
2. Try a game portal for ad revenue. [CrazyGames](https://docs.crazygames.com/faq/) pays by wire or PayPal with a €100 minimum. Whether it can pay me in Tunisia is not confirmed, and it must accept the game.
3. Later, maybe a paid unlock through a merchant of record. [A third-party list](https://dev.to/getpaidatlas/lemon-squeezy-is-shutting-down-where-to-move-if-stripe-managed-payments-doesnt-cover-your-country-2gm3) shows Paddle, Polar, Dodo Payments, Gumroad and Whop supporting Tunisia. Confirm on the provider's own site, including signup costs and how the money arrives. Don't count on PayPal for receiving.

Mobile later (needs a way to pay in USD): Google Play is $25 once, plus a 14-day closed test with 12 testers for new personal accounts. Apple is $99 per year and needs a Mac or cloud build.

## Shelved ideas, not for now

- A German interview practice game for Tunisians applying for Ausbildung. Liked it, but I don't speak German.
- "Shkoun?", a nightly group guessing game in Tunisian darija, timed for Ramadan.

## How to work with me

Keep explanations short and plain. Tell me when something is a guess. Challenge the idea or the stack if you see a real problem.
