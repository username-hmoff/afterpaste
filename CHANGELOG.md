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
- Added cases: the browser sends only the tool, account type, kinds of data and how many, and the backend refuses anything else
- Added a real Tavily search for the AI tool's terms, with a check that each quote is on the page
- Added the three rank rules, each with its reason in plain words
- Added the security page with the most serious cases first and suggested steps
- Fixed a case being saved without its message when the panel closed early, and refused requests under other site names
- Stopped flagging sample emails, package versions, plugin names and ordinary code, after a plugin message was wrongly held
- Made the warning say when it is only a guess, and turned off "Send without them" when nothing would be left to send
- Added a rule for phone numbers that lets sample ones like 0917 000 0000 through
- Let the analyst change the rank, and change, skip, finish or add steps, while the suggested rank stays visible
- Fixed passwords that passed because they looked like code, such as `password: monkey`
- Made the small model check every sentence, so a phone number no longer hides something more private beside it
- Added rules for card and ID numbers, login tokens, private keys, database logins and more key types, after a critic's 74 messages got 16 past us
- Trained the small model on numbers, HR, health and Taglish sentences
- Let the analyst close a case, showed the case number, account and time in the list, and made new cases appear by themselves
- A case with several kinds of data now names every owner and keeps every step, and long contact lists rank higher
- Linked OpenAI's articles by number, because the search returned odd addresses
- Showed the employee's "this is not private" answer in the preview, because security gets it too
- Made the buttons say when security is told, kept the message ready to copy for the company AI, and explained why real names appear in a reply
- Caught every secret in a pasted `.env` file, and names or numbers broken up by invisible characters
- Added a test that fails if the add-on starts sending or storing anything but the case
- Fixed labels mixing with ones the person typed, long lines checked only at their start, and the security page not refreshing after a save
- Caught passwords written as "the wifi password for the office is ..." and "login: admin / ...", and Philippine passport numbers
- Caught cards with an expiry date or CVV typed after them, and logins whose password has no digit
- Ran a clean test on 60 new messages from another AI: 26 of 30 private ones caught, 3 of 30 false alarms
- Let the employee say what kind of information a guess was, so the case gets a rank, an owner and steps
- Showed how sure a case is apart from how serious it is, so a disputed case keeps its rank
- Counted the terms as confirmed only when every sentence is found, and stopped using a saved copy that a newer search could not confirm
- Put who should act and the steps first on the case page, and showed steps as a plain list until the analyst changes them
- Told the person to read the safe copy first, and made editing the main button when nothing is left to send
- Added 20 scenarios that follow a message all the way to its case
- Made a long message fast to check again after a small edit
- Trained the small model on fiction, policy questions and treatment news, and caught secret phrases like "access phrase: ..."
- Kept the buttons in view however long the message is, on small screens too
- Let the employee change the safe copy in the warning, and check it again before it is sent
- Made the company AI the easy way: the message is copied for it, without keys or passwords
- Told the employee what happens after they tell security, not only what security gets
- Stopped far fewer harmless lines about people (10 of 27 before, 2 of 27 now)
- Added plain clues for health, home addresses and unpublished work, which also work without the small model
- Made a screen reader say what was found and what changed, and kept the keyboard's place on every screen
- Hid keys inside the sentences the warning lists, and made Escape during a check cancel the send
- Made the terms change the suggested steps, so a personal and a business account get different ones
- Made the preview follow the employee's answers, so it always matches what security gets
- Let the analyst correct the kind of data, which brings its own rank, owner and steps
- Said when something else in the message may be private too, and gave better questions when the kind is unknown
- Made the scenario test send the real checker's results through the server
- Trained the small model on matched pairs, after it hid "Rewrite this update." and kept the private sentence next to it
- Caught door and alarm codes, and hid passwords of several words whole
- Kept older databases working after an update
- Kept the exact rules working when the small model fails or loads slowly
- Fixed quoted secrets that were only half masked, and long messages that could skip the small model

## Dec 30, 2026

- Chose Track 2: Shadow AI and submitted the Round 1 idea
- Added the README and project rules
