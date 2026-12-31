# Changelog

## Dec 31, 2026

- Set up the project so it runs on one laptop
- Added exact rules that find keys, emails, customers and project codenames
- Added a small MiniLM model that runs in the browser and catches private sentences without a clear pattern
- Balanced its training examples after it confused statements with private text
- Added the paste page with the "Not sent yet" warning and safe copy
- Split the page in two: a plain sample chat, and AfterPaste as an add-on attached with one line
- Added the other choices: use the company AI, say it is not private, or send everything after seeing what security will get
- Let the person keep a sentence the small model only guessed was private
- Fixed three secrets that were sent with no warning, such as `password: sunflower` and `OPENAI_API_KEY=...`
- Kept the exact rules working when the small model fails or loads slowly
- Fixed secrets that were only half masked when they had spaces, and long messages that could skip the small model

## Dec 30, 2026

- Chose Track 2: Shadow AI and submitted the Round 1 idea
- Added the README and project rules
