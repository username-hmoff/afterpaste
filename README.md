# AfterPaste

AfterPaste is a working prototype of an add-on for AI chat pages. It helps when staff send company data to AI tools nobody approved. It warns the person before sending, and helps the security analyst decide what to do if the data is sent anyway.

Hack The New Year 2027, Track 2: Shadow AI. Team Hehehehe (solo).

**Status (Dec 31, 2026):** one full path works. AfterPaste holds a message on a sample chat page, warns, and offers the choices. If the person sends it anyway, security gets a ranked case with what the AI tool's terms say. A real Tavily search finds the terms pages. We picked the sentences in advance, and code checks they are still on those pages. Nebius is not connected yet. It will pick them.

## The problem

A company approves one AI assistant, but staff use others too. Many of those tasks are harmless. Sometimes a customer's details, a key or an unreleased project goes in with it, and security doesn't know which tool was used, what was shared or how serious it is.

## The gap

Many tools already find, mask or block risky pastes. [Blacksight](https://addons.mozilla.org/en-US/firefox/addon/blacksight-ai/) says it sends security only the details, not the message. [Harmonic](https://www.harmonic.security/solutions/dlp-for-genai) says it sorts AI tools by their terms, and [its browser add-on](https://www.harmonic.security/solutions/browser-based-genai-security) warns people, points them to the approved tool and tells personal accounts apart. On the product pages we read, we did not find one that puts these three things in one case:

1. **Why it is serious.** A rank with the reason in one sentence.
2. **What that AI tool's own terms say** about training, storage and deletion for that account type, with a link.
3. **Who should act, and what they could do next.**

The terms also change the steps. The same customer data gets "ask if training was turned off" on a personal account, and "ask the workspace admin how long chats are kept" on a business one.

AfterPaste adds those three. Without them, someone has to work it out by hand for every alert.

The employee gets something too. Before anything is sent, they can change the safe copy, read what that tool's terms say for their account, and see what security would get.

## Example

Lea works in sales. She pastes a customer's name and email into her personal account on an AI chat tool.

1. Rules in the browser find the name and email. AfterPaste holds the message and says "Not sent yet".
2. Lea can send a safe copy with `[CUSTOMER_1]` and `[EMAIL_1]` instead. She can change it right there, and a changed copy is checked again. The browser puts the real details back into the reply on her screen.
3. She can also use the approved tool. AfterPaste copies her message for it, without any key or password, because staff say approved tools are harder to get to. Security is not told.
4. Or she can report a false alarm, or send it as is. Both open a case. She first sees what the tool's terms say for her account, what security will get and what happens next. If AfterPaste only guessed, she can say what kind of information it is, or skip that.
5. The analyst sees a rank with the reason, how sure it is, who should act, suggested steps, and what the tool's terms say. The analyst decides what to do and can change the kind of data, the rank or the steps. The message itself is never shown.

## How it works

| Part | Job |
|---|---|
| Browser rules | Look for keys, passwords, card and ID numbers, emails, phone numbers, and customers and project codenames from a made-up list. The pasted text stays in the browser. |
| Small model in the browser | MiniLM reads every sentence, with what the rules found already hidden, and guesses if it is private. We trained a small part on top of it with made-up sentences. |
| Plain clues | Short word lists for what MiniLM often misses: an illness or treatment next to a person, a home address next to "send" or "mail", and words like "unpublished". They count as guesses too. |
| Tavily | Searches the AI tool's own help site for its terms each time a case is saved. The employee sees the last checked terms before sending. |
| Model on Nebius (not connected yet) | Will quote what the terms say about training, storage and deletion for each account type. Until then the quotes are samples picked in advance, and the page says so. |
| Quote check | Code confirms each quote is on a page Tavily returned. If even one is missing, the case says "not confirmed". |
| Ranking | Three rules, below. |

Stack: Python, FastAPI, plain HTML/CSS/JS, MiniLM through Transformers.js, pytest and Node's test runner. SQLite stores the cases.

## How the rank works

1. Start from the data. A key or health information is High. Customer, project, staff, legal or business information, or a card or ID number, is Medium. Only an email address or phone number is Low.
2. Raise it one level for a personal account, terms that could not be confirmed, or 10 or more items. High is the top.
   A list of 100 or more emails or phone numbers counts like customer data, so it starts at Medium.
3. The small model can guess that something is private, but not what it is. If the employee says what kind it is, that decides the rank. If not, it is "Needs check".

**How sure** is shown apart from the rank: "Exact match", "Employee's answer", "Only a guess" or "Disputed". So a case the employee calls not private keeps its rank, says "Disputed", and comes after the others of that rank.

These are sample rules for a demo. A company would set its own levels and numbers, such as 10 items or 100 contacts.

The analyst can change the kind of data, the rank and the steps. A new kind brings its own rank, owner and steps, and the analyst's own steps stay. The page keeps showing what was suggested. A closed case goes to the bottom of the list.

What the terms say changes the suggested steps. The terms change a rank only when they can't be confirmed, which raises it. They never lower a rank, because a tool can promise not to train on data and still store it.

## Run it

You need Python 3.14 and Node 24. In PowerShell:

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
npm install
npm run model
.venv\Scripts\python -m uvicorn app:app
```

Then open http://localhost:8000 and try the sample chat with and without AfterPaste, then open the security cases. For the Tavily search, copy `.env.example` to `.env` and add your key. Without one, the terms show as "not confirmed". `npm run model` downloads MiniLM (23 MB) once.

Tests: `npm test`, `npm run scenarios` and `.venv\Scripts\python -m pytest`. Retrain the small model: `npm run train`.

## Where things are

| Folder | What it is |
|---|---|
| `static/chat/` | A plain sample chatbot. It works alone and knows nothing about AfterPaste. |
| `static/addon/` | AfterPaste. `app.py` adds it to the chat page with one script line, as a browser extension would. |
| `static/addon/site.js` | The only part that depends on the chat page. Another chatbot needs its own version. |
| `static/security/` | The security page. It shows cases and never gets a message. |
| `cases.py` | Saves cases and ranks them. |
| `terms.py` | Searches with Tavily and checks each quote. |
| `checker/` | Trains the small part on top of MiniLM. |

## Small model results (Dec 31, 2026)

Trained on 499 made-up sentences and tested on others it never saw:

| Test | Private ones caught | False alarms |
|---|---|---|
| Everyday work messages | 24 of 25 | 0 of 25 |
| Coding messages (plugins, code, sample data) | 15 of 15 | 0 of 15 |
| Matched pairs: the same style, only the private part changes | 14 of 15 | 1 of 15 |
| Everyday lines about people, like "He asked about his order again" | 20 of 20 | 2 of 27 |

The last test found a real problem for staff: before the latest training, 10 of those 27 harmless lines were stopped. 25 of the 47 lines were run once, after the training. On those, false alarms went from 4 of 15 to 1 of 15.

Before we added coding examples to the training, the small model stopped 5 of the 15 harmless coding messages. We wrote the second test around that problem, so a third set of 30 new coding messages was run once before the last training: 9 of 10 private ones caught, 2 false alarms in 20. It is the same now.

The same author wrote those sets. So we also asked a different AI model to act as a judge and write 74 messages to break the checker:

| 74 messages from another author | Private ones caught | False alarms |
|---|---|---|
| Before the fixes | 24 of 40 | 4 of 34 |
| After the fixes | 35 of 40 | 2 of 34 |
| **Clean test:** 60 new everyday messages, run once, before any fix for them | **26 of 30** | **3 of 30** |

We used its misses to decide what to fix, so the second row is not a clean test. The clean test is the fairest number we have. We looked at the other tests more than once while improving the checker. After later fixes the same 60 messages give 29 of 30 and 2 of 30, but by then we had seen them. ChatGPT also wrote 40 messages for the version before the matched pairs, after reading our code: 17 of 20 caught, 1 false alarm in 20, and 3 safe copies that still held something private. We used those to fix it. Expect lower results on real messages. These messages are not in this repo, because they contain text shaped like real keys.

### From message to case

Catching a message is only half of the job, so 20 made-up scenarios follow it all the way. `npm run scenarios` runs the real checker, and `tests/test_scenarios.py` sends its results through the server. We wrote them before the last fixes, but we also wrote the checker, so this is a check, not proof.

| | Before the last fixes | Now |
|---|---|---|
| Private messages held | 12 of 12 | 12 of 12 |
| Harmless messages stopped | 1 of 8 | 0 of 8 |
| Safe copies that hid everything they should | 12 of 12 | 12 of 12 |
| Safe copies that still had words to send | 9 of 12 | 9 of 12 |
| Cases with a rank and an owner who can act | 6 of 12 | 12 of 12 if the employee answers, 6 of 12 if they skip the question |

In a browser on this laptop, a normal message takes about 30 ms to check. A message of 200 sentences takes 2 to 4 seconds, and about 15 ms after a small edit.

## Privacy rules

- Pasted text is never sent to the backend, saved or logged.
- Pastes never go to Tavily or Nebius.
- A case holds a staff code instead of a name.
- This project uses made-up data only.

## Limits

- The rules and the small model will miss some text, and the small model sometimes flags harmless text. It only gives a guess, so the page says so.
- MiniLM is made for English. We added a few Taglish sentences to the training, but we have not measured Taglish.
- It runs on a sample chat page. Using it on real AI sites would need a browser extension.
- It checks text, not files.
- Phone numbers are found in Philippine and US styles, or when they start with + and a country code. A bare number like 8482 6153 is not matched. Endings like 000 0000 or 123 4567 pass as sample data. Card numbers must have a valid check digit. ID numbers are found in Philippine and US formats, only when written with their dashes.
- Names are found only if they are on the customer list. In "Tell Liza that she did not pass", the small model can suspect the sentence, but a name in another sentence stays in the safe copy.
- `password=superSecret` looks like a variable name in code, so it passes. `PASSWORD=superSecret` is caught.
- Addresses at example.com, example.org and example.net pass as sample data. Sample data at any other address is still flagged.
- It checks what the person types. It can't see what a plugin or MCP server sends or reads by itself.
- The person picks the account type, so a case marks it "self-declared".
- There is no sign-in yet, so anyone using this laptop can open the security page or add a case, and the staff code is a sample. A real version needs sign-in for both. Until then the server only answers on this laptop.
- Real names are put back into the reply on the page, so the chat page could read them there. An extension should show them in its own panel.
- If the small model fails, or takes more than 3 seconds to load, only the simpler rules (exact patterns and plain clues) check the message, and the page says so.
- The storage and deletion sentences are the same for both account types. Only the training sentence differs.
- "Use the company AI" puts the message on the computer's clipboard, without keys or passwords. Other programs can read the clipboard.
- When only the small model finds something, the kind of data comes from the employee, who can skip the question or answer wrongly. The case marks it "Employee's answer", and the analyst can correct it.
- The safe copy can still hold something private that the checker missed. The warning tells the person to read it first.
- Some private messages still pass, such as "Write a PIP for Mark, he has been late 14 times". Fewer false alarms cost us 2 of the 40 private messages in the second table, which went from 37 to 35.
- A project codename that is also a normal word, like "bluefin", raises a false alarm.
- The case is saved just before the message is sent. If the page closes in between, a case can exist for a message that never left.
- The quote check shows that a sentence is on the page. It does not prove the sentence was understood correctly, so a person still decides.

## Plan

- [x] Add-on on a sample chat page, with the warning, safe copy and other choices
- [x] Case list and case page with suggested steps
- [x] Tavily search for a tool's terms
- [x] The analyst can change the kind of data, the rank and the steps
- [x] The terms change the suggested steps
- [x] 20 scenarios from message to case
- [ ] 20 more written by a person, not an AI
- [ ] A second AI tool, with its own terms
- [ ] Nebius reads the terms (waiting for account approval)
- [ ] Page showing which AI tools staff use

Progress is in [CHANGELOG.md](CHANGELOG.md).

## How I work with AI

I work on this hand in hand with Claude. I decide what gets built and how it should behave, and I review the work. Claude helped research and draft the idea and these documents, and AI coding tools will help write the code. The organizers confirmed that AI tools are allowed.
