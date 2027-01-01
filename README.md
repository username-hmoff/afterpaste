# AfterPaste

AfterPaste is a working prototype of an add-on for AI chat pages. It helps when staff send company data to AI tools nobody approved. It warns the person before sending, and helps the security analyst decide what to do if the data is sent anyway.

Hack The New Year 2027, Track 2: Shadow AI. Team Hehehehe (solo).

**Status (Jan 1, 2027):** one full path works, as a Chrome extension or on a ready page. AfterPaste holds a message on two sample chats that are built differently, warns, and offers the choices. If the person sends it anyway, security gets a ranked case with what the AI tool's terms say. A real Tavily search finds the terms pages. An AI model on Groq picks the sentences, and code checks that they are on those pages. Nebius is not connected, because our access has not come yet. The extension only runs on our two sample chats, not on real AI sites.

![The warning before sending. It lists a customer and an email address, and shows a safe copy that can be changed.](docs/warning.png)

If the person sends it anyway, security gets a case with a rank, the reason and suggested steps, but never the message:

![A case ranked High for health information, with the reason, who should act and four suggested steps.](docs/case.png)

The case quotes what the AI tool's own terms say, with links. The two sample chats are not real tools, so SampleChat uses ChatGPT's terms and DeskChat uses Gemini's:

![The same health note, sent to DeskChat. The steps now warn not to count on deleting, and Gemini's sentences about training, storage and deletion each have a link.](docs/terms.png)

## Run it

You need Python 3.14 and Node 24. The install takes about 5 minutes and 500 MB, most of it for running the two small models. In PowerShell:

```powershell
git clone https://github.com/username-hmoff/afterpaste
cd afterpaste
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
npm install
npm run model
.venv\Scripts\python -m uvicorn app:app
```

Open http://localhost:8000 and choose "SampleChat with AfterPaste". Send one of these. They are also on the buttons above the message box:

- `Write a payment reminder to Ana Cruz at ana.cruz@northpine.test.` The rules find a customer and an email.
- `Write a kind note asking the team to swap shifts on Thursdays. Rina is out for dialysis every Thursday.` No exact rule fits, so AfterPaste says it is only a guess.
- `Give me a slogan for a coffee shop.` This one is sent without a warning.

If you send one anyway, open "Security cases" to see what security gets. AfterPaste knows names from a made-up customer list, and hides other names beside an email or phone number or in a record. A name you invent anywhere else is not always caught.

**As a Chrome extension:** keep the server running. In Chrome, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the `static/addon` folder. Then open http://localhost:8000/samplechat or http://localhost:8000/deskchat. Both pages have no AfterPaste of their own. The extension may only run on these two addresses.

**Keys:** copy `.env.example` to `.env` and add your Tavily and Groq keys. Without a Groq key, the quotes are samples picked in advance, and the page says so. Without a Tavily key, everything else works, but the terms stay unknown and both pages say so. The pictures above show cases made with a key.

Tests: `npm test`, `npm run scenarios` and `.venv\Scripts\python -m pytest`. Retrain the small model: `npm run train`.

## The problem

A company approves one AI assistant, but staff use others too. Many of those tasks are harmless. Sometimes a customer's details, a key or an unreleased project goes in with it, and security doesn't know which tool was used, what was shared or how serious it is.

OWASP, a nonprofit that publishes security guides, lists this as its own risk: [DSGAI03, Shadow AI & Unsanctioned Data Flows](https://genai.owasp.org/resource/owasp-genai-data-security-risks-mitigations-2026/). [docs/owasp.md](docs/owasp.md) shows which of its suggestions AfterPaste follows, and which it does not.

## The gap

Many tools already find, mask or block risky pastes. [Blacksight](https://addons.mozilla.org/en-US/firefox/addon/blacksight-ai/) says it sends security only the details, not the message. [Harmonic](https://www.harmonic.security/solutions/dlp-for-genai) says it sorts AI tools by their terms, and [its browser add-on](https://www.harmonic.security/solutions/browser-based-genai-security) warns people, points them to the approved tool and tells personal accounts apart. On the product pages we read, we did not find one that puts these three things in one case:

1. **Why it is serious.** A rank with the reason in one sentence.
2. **What that AI tool's own terms say** about training, storage and deletion for that account type, with a link.
3. **Who should act, and what they could do next.**

The terms also change the steps. The same customer data gets "ask if data sharing was turned off" on a personal account, and "ask the workspace admin how long chats are kept" on a business one.

They change between tools as well. Health information sent to a personal account is High in both sample chats. In SampleChat, which uses ChatGPT's terms, the last step is to delete the chat, which can take 30 days. In DeskChat, which uses Gemini's, the step says not to count on deleting, because chats that human reviewers saw stay for up to three years.

AfterPaste adds those three.

The employee gets something too. Before anything is sent, they can change the safe copy, read what that tool's terms say for their account, and see what security would get.

## Example

Lea works in sales. She pastes a customer's name and email into her personal account on an AI chat tool.

1. Rules in the browser find the name and email. AfterPaste holds the message and says "Not sent yet".
2. Lea can send a safe copy with `[CUSTOMER_1]` and `[EMAIL_1]` instead. She can change it right there, and a changed copy is checked again. The browser puts the real details back into the reply on the page.
3. She can also use the approved tool. AfterPaste copies her message for it, without the keys and passwords it finds, because staff say approved tools are harder to get to. Security is not told.
4. Or she can report a false alarm, or send it as is. Both open a case. She first sees what the tool's terms say for her account, what security will get and what happens next. If AfterPaste only guessed, she can say what kind of information it is, or skip that.
5. The analyst sees all cases in a list, the most serious first. Each one has a rank with the reason, how sure it is, who should act, the OWASP risk, suggested steps, and what the tool's terms say. The analyst decides what to do and can change the kind of data, the rank or the steps. The message itself is never shown.

## How it works

| Part | Job |
|---|---|
| Browser rules | Look for keys, passwords, card and ID numbers, emails, phone numbers, and customers and project codenames from a made-up list. The pasted text stays in the browser. |
| Small model in the browser | MiniLM reads every sentence, with what the rules found already hidden, and guesses if it is private. We trained a small part on top of it with made-up sentences. It weighs the meaning from MiniLM together with the single words in the sentence. |
| Plain clues | Short word lists for what MiniLM often misses: an illness, a treatment or a final warning next to a person, a home address next to "send" or "mail", and words like "unpublished". They count as guesses too. |
| Name-finder in the browser | A second small model, [pii-small](https://huggingface.co/newmean-ai/pii-small) (7 MB). It runs only after a warning, so it never starts one. It hides names and addresses that the others left in the safe copy. The employee can also choose "Hide only the names", which keeps the rest of a sentence about a person. |
| Safe copy | Hides the private part and keeps the request, such as "Write a payment reminder", so the AI still knows what to do. If a sum needs the hidden numbers, it says the AI can't work it out. |
| Tavily | Searches the AI tool's own help site for its terms each time a case is saved. The employee sees the last checked terms before sending. The analyst can also ask it live if a deleted chat is really gone. There Tavily picks the passage itself, and code keeps only the lines that are on the page. |
| Model on Groq (`gpt-oss-120b`) | Reads numbered sentences from the public pages Tavily found. For training, storage and deletion it answers only with a number and a meaning from our list, so it can't write a quote itself. Code checks that the sentence has words that fit the meaning. We wrote the step for each meaning. If Groq has no key, is over its limit or gives an answer that doesn't fit, the case uses quotes picked in advance and the page says "Sample". Nebius access has not come yet. |
| Quote check | Code confirms each quote is on a page Tavily returned. If even one is missing, the case says "not confirmed". |
| Ranking | Three rules, below. |

Stack: Python, FastAPI, plain HTML/CSS/JS, MiniLM and pii-small through Transformers.js, pytest and Node's test runner. SQLite stores the cases. pii-small is Apache-2.0, powered by [newmean.ai](https://newmean.ai).

## How the rank works

1. Start from the harm. We use the three levels of [NIST SP 800-122](https://nvlpubs.nist.gov/nistpubs/legacy/sp/nistspecialpublication800-122.pdf), a published guide on how much harm a leak of personal data could do. NIST says "moderate" where we say Medium.

   | Level | Harm it could do | Our sample rule |
   |---|---|---|
   | High | Severe | A key or password, health information, a card or ID number |
   | Medium | Serious | Customer, staff, legal, business or project information |
   | Low | Limited | Only an email address or a phone number |

   NIST says ID numbers, medical history and financial accounts are more sensitive than a phone number. The exact level for each kind is our own choice, and NIST has not reviewed it. Keys are not personal data, so we rank them High because someone could use them right away.
2. Raise it one level, once, if it went to a personal account or has 10 or more items. High is the top.
   A list of 100 or more emails or phone numbers counts like customer data, so it starts at Medium.
3. The small model can guess that something is private, but not what it is. If the employee says what kind it is, that decides the rank. If not, it is "Needs check".

**How sure** is shown apart from the rank: "Exact match", "Employee's answer", "Only a guess" or "Disputed". So a case the employee calls not private keeps its rank, says "Disputed", and comes after the others of that rank.

So the rank answers two questions: how much harm could this data do, and where did it go? These are sample rules for a demo. A company would set its own levels and numbers, such as 10 items or 100 contacts. The published guides behind the rules, including ISO/IEC 27001, are in [docs/ranking.md](docs/ranking.md).

The analyst can change the kind of data, the rank and the steps. A new kind brings its own rank, owner and steps, but a found key or password always keeps its own, and the analyst's own steps stay. The page keeps showing what was suggested. A closed case goes to the bottom of the list.

What the terms say changes the suggested steps. They never change the rank. A tool can promise not to train on data and still store it, and a failed search says nothing about the harm. When the terms can't be confirmed, the case says so and adds a step to read them.

## Where things are

| Folder | What it is |
|---|---|
| `static/chat/`, `static/deskchat/` | Two plain sample chatbots, built differently. They work alone and know nothing about AfterPaste. |
| `static/addon/` | AfterPaste. The folder is also the Chrome extension: `manifest.json` names the pages, and `extension.js` adds one script line to them. Without the extension, `app.py` adds the same line. |
| `static/addon/site.js` | The only part that depends on the chat page. Each chatbot needs one line here. |
| `static/security/` | The security page. It shows cases and never gets a message. |
| `cases.py` | Saves cases and ranks them. |
| `terms.py` | Searches with Tavily and checks each quote. |
| `checker/` | Trains the small part on top of MiniLM. |

## How well it works

On Jan 1 a different AI model wrote 120 new messages without seeing our code. We ran them once, after the last training:

| The same 120 new messages | Private ones caught | Harmless ones stopped |
|---|---|---|
| The version before the last training | 51 of 60 | 3 of 60 |
| **Today's version** | **58 of 60** | **3 of 60** |

So it now misses 2 of 60, not 9, and the false alarms stayed the same. These are made-up messages, and real ones will be harder. Another 120 new messages about work and study, written after that version was chosen, gave the same result: 58 of 60 and 3 of 60. All the tests, and what went wrong in them, are in [docs/results.md](docs/results.md).

**A harder set gave a weaker result.** On 120 new messages with many short pasted records, it caught 52 of 60 and stopped 10 of 60 harmless ones. Two bigger models did about the same, so we kept the small one. The [results](docs/results.md) show all three.

**Safe copies.** On 80 more new messages, 62 private ones were stopped. An AI judge that did not know which version it read found a leak in 24 of those safe copies before the name-finder and in 7 with it. With "Hide only the names", the AI could still help with 39 of 62, not 10, and 8 leaked.

## Privacy rules

- Pasted text is never sent to the backend, saved or logged.
- Pastes never go to Tavily or Groq. Groq only gets public page text and the name of the AI tool and account type.
- A case holds a staff code instead of a name.
- This project uses made-up data only.

## Limits

- It misses some private text and stops some harmless text, so the warning tells the person to read the safe copy first.
- "Hide only the names" can show a company matter that the word list doesn't know, so it is never on by itself.
- It runs on two sample chats, not on real AI sites. Each real site needs its own line of code and testing.
- It checks text that the person types, not files, and not what a plugin sends by itself.
- MiniLM is made for English, so mixed Tagalog and English can be weaker. In the newest test it caught 19 of 20 private Taglish messages and stopped none of 20 harmless ones.
- It can still stop homework and textbook cases, such as an accounting exercise about a made-up company.
- There is no sign-in yet, so the server only answers on this laptop and the staff code is a sample.
- The quote check shows that a sentence is on the page, not that it was understood correctly. A person still decides.

The full list is in [docs/limits.md](docs/limits.md).

## Who would pay for it

This is a plan. We have not tested it with buyers yet.

- **First buyer:** customer support companies in the Philippines. They handle other companies' customer data every day. Later, other companies of 50 to 500 people without a full security team. One person, such as the IT lead, reads the cases. In a [WatchGuard survey](https://itbrief.com.au/story/watchguard-warns-of-shadow-ai-weak-security-habits) of 684 staff at companies this size, 64% said they use unauthorized AI tools for work.
- **Price:** $3 per employee per month, after 30 free days with one team. For comparison, [Chrome Enterprise Premium](https://chromeenterprise.google/products/chrome-enterprise-premium/) lists $6 and covers much more than AI chats, and [Blacksight DLP](https://dlp.blacksight.io/pricing) starts at $7. We have not tested our price with buyers.
- **Sold through:** IT providers that already look after small companies.
- **Our costs:** hosting, terms searches and a model on Groq that reads the terms. Messages are checked on the employee's computer, so there is no AI fee for each one.

## Plan

- [x] Add-on on a sample chat page, with the warning, safe copy and other choices
- [x] Case list and case page with suggested steps
- [x] Tavily search for a tool's terms
- [x] A live Tavily question on every case
- [x] The analyst can change the kind of data, the rank and the steps
- [x] The terms change the suggested steps
- [x] 20 scenarios from message to case
- [x] New design, and the OWASP risk on every case
- [x] A second sample chat with another AI tool's terms
- [x] Chrome extension, on our two sample chats
- [ ] 20 more written by a person, not an AI
- [x] An AI model on Groq picks the sentences from the terms
- [ ] The same job on Nebius (waiting for account approval)
- [ ] Real AI sites, one at a time
- [ ] Page showing which AI tools staff use

Progress is in [CHANGELOG.md](CHANGELOG.md).

## How I work with AI

I work on this with Claude. I decide what gets built and how it should behave, and I review the work. Claude helped research and draft the idea and these documents, and AI coding tools helped write the code. The organizers confirmed that AI tools are allowed.
