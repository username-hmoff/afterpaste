# Changelog

## Jan 1, 2027

Changes after the Round 2 mentor's feedback:

- Redesigned the security page as an inbox: cases on the left, the open one on the right, with the terms beside the steps
- Redesigned the sample chat, the warning and the start page, and added sample messages on buttons
- Kept the buttons in place when the tool's terms appear, so nobody presses the wrong one
- Grouped the cases by rank. A case with unsaved changes says so in the list, and no longer stops new cases from appearing
- Corrected the README and the OWASP page where they said more than the code does
- Enter sends a message, as in other chatbots, and the sample note keeps a useful safe copy
- AfterPaste is now also a Chrome extension. It only runs on our two sample chats
- Added DeskChat, a second sample chat that is built differently and uses Gemini's terms, so the same data gets different steps
- An AI model on Groq now picks the sentences from the tool's public terms, and the steps follow what it found. It answers with a number and a meaning, so it can't make up a quote. Without an answer that fits, the labelled sample is used
- Trained the checker again with 2,648 sentences, including homework, sums and textbook cases. On 120 new messages it caught 58 of 60 private ones, not 51, and stopped 3 of 60 harmless ones, as before
- A card or ID number next to customer data now ranks High. It used to rank Medium
- The checker now weighs single words next to the meaning of a sentence. On 120 new messages it stopped 2 of 60 harmless ones, not 8, and caught 50 of 60 private ones, not 47
- A failed terms search no longer raises a rank. The case says the terms are not confirmed and adds a step
- Added docs/ranking.md: the published guides behind the rank
- Ranks now start from the harm levels of NIST SP 800-122, and every case says so. A card or ID number moved from Medium to High
- Trained with 35 matched sentences. On 120 new messages it caught 57 of 60 private ones and stopped 4 of 60 harmless ones, against 55 and 5 before
- Tested the version before that once on 120 other messages: 55 of 60 caught, 10 of 60 harmless ones stopped
- Fixed a password that was missed when a full stop came right after it
- The analyst can ask Tavily live if a deleted chat is really gone. It shows the page's own words, not an AI answer
- The public's forum posts on Google's help site no longer count as an official page
- Fixed Enter on the account choice, which sent the message at once
- Named the OWASP risk on every case, and wrote down which OWASP suggestions we follow and which we do not
- Added who would pay for it, with a planned price
- Moved "delete the chat" after checking it, because security may need to look at it first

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
- Showed the employee what the tool's terms say for their account, before they send
- Helped when a safe copy has too few words left
- Said more clearly what Tavily does and what other products already do
- Fixed: lists of numbers and ordinary words no longer look like phones, cards or keys, and Send stays on the screen after a long chat
- Fixed: with a real mouse click, a harmless message stayed in the box and was never sent. Scripted tests did not show it
- "This is not private" always reaches security, also for a guess, and the security analyst is named first
- Finds names, phones and keys split by a line break, card numbers copied from Excel cells, Word hyphens, and names inside file names
- Trained on 68 more sentences, mostly Taglish: private Taglish messages caught went from 15 to 20 of 25 in a new test, which also picked the best of three versions
- Trained on 44 more sentences, many in Taglish, after office staff in a test were stopped too often. Two new clean tests are in `docs/results.md`, with the weak Taglish result
- Passwords like `Name2024!` near the word "password" are found in Taglish sentences too
- Security page: shows the number of items in the list, keeps closed cases apart, warns before unsaved changes are lost, and never closes a case with new steps the analyst has not seen
- The README starts with pictures and how to run it. Full test results and limits moved to `docs/`
- Fixed: the tests also pass on a normal Windows clone, where git changes line endings
- Without a Tavily key, the case now says so instead of "the search failed"
- Fixed: Escape while a case is being saved now stops the message, and "Send my version as it is" sends what is in the box now
- Fixed: a key is counted once, and a ticked sentence that was deleted is no longer reported
- Made the warning shorter, so the safe copy stays visible above the buttons on a phone
- Underlined the real words that AfterPaste puts back into a reply
- Shortened the case titles: the most serious kind first, the rest under the details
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
