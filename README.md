# AfterPaste

AfterPaste is an add-on for AI chat pages. It helps when staff send company data to AI tools nobody approved. It warns the person before sending, and helps the security analyst decide what to do if the data is sent anyway.

Hack The New Year 2027, Track 2: Shadow AI. Team Hehehehe (solo).

**Status (Dec 31, 2026):** one full path works. AfterPaste holds a message on a sample chat page, warns, and offers the choices. If the person sends it anyway, security gets a ranked case with the AI tool's terms, found by a real Tavily search. Nebius is not connected yet.

## The problem

A company approves one AI assistant, but staff use others too. Most of that use is harmless. Sometimes a customer's details, a key or an unreleased project goes in with it, and security doesn't know which tool was used, what was shared or how serious it is.

## The gap

Many tools already find, mask or block risky pastes, and some tell security without showing the message. On the product pages we read, we did not find one that puts these three things in one case:

1. **Why it is serious.** A rank with the reason in one sentence.
2. **What that AI tool's own terms say** about training, storage and deletion for that account type, with a link.
3. **Who should act, and what they could do next.**

AfterPaste adds those three. Without them, someone has to work it out by hand for every alert.

## Example

Lea works in sales. She pastes a customer's name and email into her personal account on an AI chat tool.

1. Rules in the browser find the name and email. AfterPaste holds the message and says "Not sent yet".
2. Lea can send a safe copy with `[CUSTOMER_1]` and `[EMAIL_1]` instead. The browser puts the real details back into the reply on her screen.
3. She can also use the approved tool, report a false alarm, or send it as is. Sending as is opens a case, and she is told what security will see.
4. The analyst sees the tool, account type, type of data, a rank with the reason, and suggested steps. The analyst decides what to do and can change the rank or the steps. The message itself is never shown.

## How it works

| Part | Job |
|---|---|
| Browser rules | Look for keys, passwords, card and ID numbers, emails, phone numbers, and customers and project codenames from a made-up list. The pasted text stays in the browser. |
| Small model in the browser | MiniLM reads every sentence, with what the rules found already hidden, and guesses if it is private. We trained a small part on top of it with made-up sentences. |
| Tavily | Searches the AI tool's own help site for its terms each time a case is saved. |
| Model on Nebius (not connected yet) | Will quote what the terms say about training, storage and deletion for each account type. Until then the quotes are samples picked in advance, and the page says so. |
| Quote check | Code confirms each quote is on the page Tavily returned. If not, the case says "not confirmed". |
| Ranking | Three rules, below. |

Stack: Python, FastAPI, plain HTML/CSS/JS, MiniLM through Transformers.js, pytest and Node's test runner. SQLite stores the cases.

## How the rank works

1. Start from the data. A key is High. Customer or project data, or a card or ID number, is Medium. Only an email address or phone number is Low.
2. Raise it one level for a personal account, terms that could not be confirmed, or 10 or more items. High is the top.
   A list of 100 or more emails or phone numbers counts like customer data, so it starts at Medium.
3. If only the small model's guess found it, or a guess comes with nothing more than an email address or phone number, or the employee says it is not private, it is "Needs check". The reason then says what the rank would be if the employee is wrong. Keys are always High.

The analyst can change the rank and the steps. The page keeps showing what was suggested. A closed case goes to the bottom of the list.

What the terms say is there to inform the analyst. The terms change a rank only when they can't be confirmed, which raises it. They never lower a rank, because a tool can promise not to train on data and still store it.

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

Tests: `npm test` and `.venv\Scripts\python -m pytest`. Retrain the small model: `npm run train`.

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

Trained on 324 made-up sentences and tested on others it never saw:

| Test | Private ones caught | False alarms |
|---|---|---|
| Everyday work messages | 24 of 25 | 0 of 25 |
| Coding messages (plugins, code, sample data) | 14 of 15 | 0 of 15 |

Before we added coding examples to the training, the small model stopped 5 of the 15 harmless coding messages. We wrote the second test around that problem, so a third set of 30 new coding messages was run once: 9 of 10 private ones caught, 2 false alarms in 20.

The same author wrote those sets. So we also asked a different AI model to act as a judge and write 74 messages to break the checker:

| 74 messages from another author | Private ones caught | False alarms |
|---|---|---|
| Before the fixes | 24 of 40 | 4 of 34 |
| After the fixes | 36 of 40 | 3 of 34 |
| **Clean test:** 60 new everyday messages, run once, before any fix for them | **26 of 30** | **3 of 30** |

We used its misses to decide what to fix, so the second row is not a clean test. The clean test is the fairest number we have. We looked at the other tests more than once while improving the checker. Expect lower results on real messages. These messages are not in this repo, because they contain text shaped like real keys.

## Privacy rules

- Pasted text is never sent to the backend, saved or logged.
- Pastes never go to Tavily or Nebius.
- A case holds a staff code instead of a name.
- This project uses made-up data only.

## Limits

- The rules and the small model will miss some text, and the small model sometimes flags harmless text. It only gives a guess, so the page says so.
- MiniLM is made for English. We added a few Taglish sentences to the training, but we have not measured Taglish.
- It runs on a sample chat page. Using it on real AI sites would need a browser extension.
- A password with spaces and no quote marks, like `password: correct horse battery`, is only partly hidden. The person sees the safe copy before sending it.
- It checks text, not files.
- Phone numbers are found in Philippine and US styles, or when they start with + and a country code. A bare number like 8482 6153 is not matched. Endings like 000 0000 or 123 4567 pass as sample data. Card numbers must have a valid check digit. ID numbers are found in Philippine and US formats, only when written with their dashes.
- Names are found only if they are on the customer list. In "Tell Liza that she did not pass", the small model can suspect the sentence, but a name in another sentence stays in the safe copy.
- `password=superSecret` looks like a variable name in code, so it passes. `PASSWORD=superSecret` is caught.
- Addresses at example.com, example.org and example.net pass as sample data. Sample data at any other address is still flagged.
- It checks what the person types. It can't see what a plugin or MCP server sends or reads by itself.
- The person picks the account type, so a case marks it "self-declared".
- There is no sign-in yet, so anyone using this laptop can open the security page or add a case, and the staff code is a sample. A real version needs sign-in for both. Until then the server only answers on this laptop.
- Real names are put back into the reply on the page, so the chat page could read them there. An extension should show them in its own panel.
- If the small model fails, or takes more than 3 seconds to load, only the exact rules check the message, and the page says so.
- The storage and deletion sentences are the same for both account types. Only the training sentence differs.
- When only the small model finds something, the case can't say what kind of data it was, so its rank is "Needs check" and the first step is to ask the employee.
- The quote check shows that a sentence is on the page. It does not prove the sentence was understood correctly, so a person still decides.

## Plan

- [x] Add-on on a sample chat page, with the warning, safe copy and other choices
- [x] Case list and case page with suggested steps
- [x] Tavily search for a tool's terms
- [x] The analyst can change the rank and steps
- [ ] 20 more test cases written by a person, not an AI
- [ ] Nebius reads the terms (waiting for account approval)
- [ ] Page showing which AI tools staff use

Progress is in [CHANGELOG.md](CHANGELOG.md).

## How I work with AI

I work on this hand in hand with Claude. I decide what gets built and how it should behave, and I review the work. Claude helped research and draft the idea and these documents, and AI coding tools will help write the code. The organizers confirmed that AI tools are allowed.
