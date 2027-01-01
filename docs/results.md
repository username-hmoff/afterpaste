# Test results (Dec 31, 2026 and Jan 1, 2027)

Trained on 2,648 made-up sentences and tested on others it never saw:

| Test | Private ones caught | False alarms |
|---|---|---|
| Everyday work messages | 23 of 25 | 0 of 25 |
| Coding messages (plugins, code, sample data) | 15 of 15 | 0 of 15 |
| Matched pairs: the same style, only the private part changes | 10 of 15 | 1 of 15 |
| Everyday lines about people, like "He asked about his order again" | 20 of 20 | 5 of 27 |

These numbers are for the small model alone. In the full checker, the word lists catch 4 more of the private ones. Before the last training, the matched pairs were 12 of 15 and the lines about people 3 of 27, so those two got a little worse while the new blind tests got better.

The last test found a real problem for staff: before a training on December 31, 10 of those 27 harmless lines were stopped. 25 of the 47 lines were run once, after the training. On those, false alarms went from 4 of 15 to 1 of 15.

Before we added coding examples to the training, the small model stopped 5 of the 15 harmless coding messages. We wrote the second test around that problem, so a third set of 30 new coding messages was run once before the last training: 9 of 10 private ones caught, 2 false alarms in 20.

The same author wrote those sets. So we also asked a different AI model to act as a judge and write 74 messages to break the checker:

| 74 messages from another author | Private ones caught | False alarms |
|---|---|---|
| Before the fixes | 24 of 40 | 4 of 34 |
| After the fixes | 35 of 40 | 2 of 34 |
| **Clean test:** 60 new everyday messages, run once, before any fix for them | **26 of 30** | **3 of 30** |

We used its misses to decide what to fix, so the second row is not a clean test. We looked at the other tests more than once while improving the checker. After later fixes the same 60 messages give 29 of 30 and 2 of 30, but by then we had seen them. ChatGPT also wrote 40 messages for the version before the matched pairs, after reading our code: 17 of 20 caught, 1 false alarm in 20, and 3 safe copies that still held something private. We used those to fix it. Expect lower results on real messages. These messages are not in this repo, because they contain text shaped like real keys.

## Today's version: the rules from our research, on the hardest tests so far

We turned ChatGPT's research into [eight written rules](rules.md). Then another AI model wrote two new sets of 120 messages that are hard on purpose: the harmless ones look almost like the private ones. Each set was run once, on the version before the rules and on the version with them. We set the rule before: fewer mistakes stays, and in a tie fewer false alarms.

| Hard messages, half of them private | Version | Private ones caught | Harmless ones stopped |
|---|---|---|---|
| First 120 | Before the rules | 51 of 60 | 18 of 60 |
| | With the rules | 52 of 60 | 18 of 60 |
| Next 120, after fixes from the first set | Before the rules | 51 of 60 | 25 of 60 |
| | With the rules | 49 of 60 | 22 of 60 |

| **Last 160, on the finished version** | Before the rules | 74 of 80 | 20 of 80 |
| | **With the rules (today)** | **75 of 80** | **17 of 80** |

The last row is the one to quote. 40 of those 160 messages are ordinary ones, as staff would type on a normal day. There it caught **19 of 20 and stopped none of 20**. On the 120 hard ones it caught 56 of 60 and stopped 17 of 60. So the rules help a little on new messages, and they make the checker easier to explain and to test.

**What the tests and a security check found:** pasted lists and records are still missed when no line says who they are about. Farewell cards, room changes and thank-you notes about a named person are often stopped. And our first study rule was unsafe: one word such as "homework" could let a message about a real person through. Seven of nine test messages got past it. It was never live. Now such a word only raises the bar for the model's guess, and the messages are part of `npm test`.

**What we tried and did not keep.** AI models wrote 330 pairs of sentences from the rules and from ordinary work talk. Training the small part with them was not better on the sets we compared. Then we trained MiniLM itself, on sentences and whole messages, with 200 more pairs. On four sets that were left out of that training, the best of 15 settings made 55 mistakes in 480 messages, and today's checker made 62. We had decided to change only for 10 fewer, so MiniLM stays as it is. More pairs of whole messages helped, so that is the next thing to try.

## The name-finder

The safe copies had two problems. They were often too empty, and in pasted records a name could stay. So we tested two small models that find names, on 120 new messages: bert-base-NER (about 109 MB) and pii-small (7 MB). pii-small found 24 of 26 names in Taglish, and the other one 12, so we took pii-small. On its own it showed 4 of 20 company secrets, so it now only adds hiding, and "Hide only the names" is the employee's choice.

Then another AI model wrote 80 new messages. The code was finished first, and we ran them once. The checker stopped 62 of 65 private ones and none of 15 harmless ones. Two AI judges each read half of the 62 safe copies, without knowing which version made them:

| The same 62 messages | The AI could still help | Something leaked | Could help and no leak |
|---|---|---|---|
| Before the name-finder | 10 | 24 | 1 |
| **With it, as the copy starts** | 10 | **7** | 7 |
| With "Hide only the names" ticked | **39** | 8 | **32** |

What it means: names are hidden much better, but the copy is only more useful when the employee ticks the choice and reads it. Of the 7 leaks that were left, 6 were names in pasted records and 1 was a company plan that the checker missed.

After this test we added one rule: a surname right after a first name is hidden too. The numbers above are from before that rule. The set is small, and the judges were AI, not people.

## The training on the morning of January 1

ChatGPT tested homework and sample calculations, such as "Mira has 24 pencils and gives Leo 6". Our checker stopped 2 of its 7 harmless ones. In our own list of 20, it stopped 9. So we trained again, in six rounds:

1. **Measure.** We wrote 34 practice messages with sums and textbook cases. They only helped us choose and were never used for training.
2. **Wider examples.** Two AI models wrote 630 sentences from about 30 kinds of work and school. Alone they brought little.
3. **Used tests.** The blind messages we had already used became training sentences.
4. **Weigh the words more.** Single words now count 1.5 times as much, and the weights may grow larger. We also tried pairs of words, the other sentences of the message, and a curved version. They were no better, or only slightly better and harder to explain. Not kept.
5. **First blind test and fixes.** We added 92 sentences for the weak spots and made one clue rule simpler.
6. **Last blind test.** Nothing in the checker changed after it.

We decided before the tests that the version with fewer mistakes stays. Each version ran once on each set:

| New messages, written by another AI model | Version | Private ones caught | Harmless ones stopped |
|---|---|---|---|
| 120, in round 5 | Before | 55 of 60 | 3 of 60 |
| | New, not final yet | 57 of 60 | 1 of 60 |
| **120 more, after the last training** | Before | 51 of 60 | 3 of 60 |
| | **Today** | **58 of 60** | **3 of 60** |

The last row is the one to quote. In English it caught 39 of 40 and stopped 3 of 40. In mixed Tagalog and English it caught 19 of 20 and stopped none of 20. In our own list of 20 sums and textbook cases, it now stops 3, not 9.

**What it still gets wrong:** it missed a complaint about a team lead's comments and a report about a teacher taking money. It stopped a textbook patient, an accounting exercise and a cover letter.

**What this means at work:** most messages are harmless, so false alarms add up. If 5 of every 100 messages were private and these rates held, about half of the warnings would be right. We have not measured real use. 120 messages is a small test, and AI models wrote them.

**The older messages are no longer a test.** Apart from the last set, all blind messages are now part of the training, as single sentences with keys and emails hidden. Their results are history.

## Is a bigger model better?

We tested two bigger models that also run in the browser, trained the same way. Another AI model wrote 120 new messages, with many short pasted records, such as "Student: ... / Attendance: ...". Each model saw them once. The rule was set before: switch only if a bigger one is clearly better.

| Model | Download | New messages: caught | New messages: stopped | This set and the one below: caught | Stopped |
|---|---|---|---|---|---|
| **MiniLM (kept)** | 23 MB | 52 of 60 | 10 of 60 | 110 of 120 | 13 of 120 |
| BGE-small | 34 MB | 53 of 60 | 8 of 60 | 111 of 120 | 11 of 120 |
| Multilingual E5-small | 118 MB | 50 of 60 | 8 of 60 | 110 of 120 | 10 of 120 |

The gaps are too small to call a winner, so MiniLM stays, because it is the smallest. A large model on Groq would need the message itself, and that breaks the main rule: the message stays in the browser.

**The useful lesson:** records are harder for all three. The checker reads one line at a time, so "Student: Lena" and "self harm concerns" on two lines look harmless apart. We hide the name when a line such as "Diagnosis:" or "Balance:" follows, but many kinds of records are still missed. Afterwards we fixed one false alarm from this set, an empty form for "John Doe". The numbers are from before that fix.

## One more check, with a set that chose nothing

The last test above also decided which version stays, so its number could be a little lucky. So another AI model wrote 120 more messages about 13 kinds of work and study. We ran them once: **58 of 60 caught and 3 of 60 stopped**, the same as before. The version before this step gave the same result, so this set did not choose anything.

**Does the safe copy still work?** Another AI model judged the 58 safe copies without knowing which version made them:

| The same 58 messages | Copies that still showed something private | Copies the AI could still help with |
|---|---|---|
| Before | 2 of 58 | 9 of 58 |
| **After** | **0 of 58** | **10 of 58** |

The judge found no leak in these 58, but an outside review then found one: a name or codename in small letters could stay in the request. That is fixed, and the copies were not judged again.

So the copies are often too empty. When the small model is the one that finds something, it hides most of the sentence, and many messages are only one or two sentences. Then the warning says there may be too little left, and the company AI is the better way. Copies work best when only a name, an email or a key has to go. This was one judge and one small set, and real use can differ.

## The blind test earlier that morning

The trained part used to look only at the meaning of a sentence, as numbers from MiniLM. Now it also weighs the single words. "We", "our" and "his" push towards private. "How", "what" and "usually" push towards harmless. It is still one weighted sum, so anyone can read the weights in `static/addon/head.json`.

It went through five rounds:

1. **Find the weak spots.** On all our older messages, most false alarms were general questions, and most misses were business plans and Taglish.
2. **Change the cut-off or add a rule for questions.** Little gain, so not kept.
3. **More sentences, or a small neural layer.** 198 new sentences alone brought nothing. The neural layer was worse. Not kept.
4. **Add the single words.** A large gain, also on sets that were left out of the training. Kept.
5. **Balance the training.** Words like "she" and "our" had counted as private, because most training lines with them were. We added harmless lines with the same words. Kept.

We decided before each blind test that the version with fewer mistakes stays. Each version ran once:

| New messages, written by another AI model | Version | Private ones caught | Harmless ones stopped |
|---|---|---|---|
| 240, after step 4 and 5 | This morning | 100 of 120 | 12 of 120 |
| | New | 104 of 120 | 4 of 120 |
| 120 more, after that training | This morning | 47 of 60 | 8 of 60 |
| | New | 50 of 60 | 2 of 60 |

In English it caught 33 of 40 and stopped 2 of 40. In mixed Tagalog and English it caught 17 of 20 and stopped none of 20. After that test we only added "I have" and "I was" to the plain health clue, because it missed "I've been diagnosed with ADHD".

**What it missed:** 6 of the 10 misses were people writing about themselves, such as their own debt or second job.

## The blind test before that

ChatGPT suggested more **matched pairs** for the training: the same wording, where only the private part changes. We added 35 such sentences. Then a different AI model wrote 120 new messages without seeing our code, training or tests. We ran them once on each version, and had decided before that the one with fewer mistakes stays:

| The same 120 new messages | Private ones caught | Harmless ones stopped |
|---|---|---|
| Before the matched pairs | 55 of 60 | 5 of 60 |
| **With them** | **57 of 60** | **4 of 60** |
| With them, English only | 37 of 40 | 2 of 40 |
| With them, mixed Tagalog and English | 20 of 20 | 2 of 20 |

The gain is small: 3 fewer mistakes in 120. The test also chose between two versions, so it is a little less clean.

We also tried two other ideas and did not keep them. 50 more sentences brought no gain. A MiniLM that knows many languages, Tagalog too, caught fewer private messages (111 of 135, not 127) and made more false alarms (16 of 142, not 13) over all our tests.

## The first blind test on Jan 1

On Jan 1 a different AI model wrote 120 other messages the same way. We ran them once, on the version before the matched pairs:

| 120 new messages, run once | Private ones caught | Harmless ones stopped |
|---|---|---|
| English | 37 of 40 | 4 of 40 |
| Mixed Tagalog and English | 18 of 20 | 6 of 20 |
| **Together** | **55 of 60** | **10 of 60** |

One miss was a password. A full stop after it made it look like an email address. That rule is fixed, and the numbers above are from before the fix.

Most false alarms were general questions, such as how to reset a password. We trained a new version with 52 more sentences to fix this. It stopped only 6 of these 60, but on our other tests it caught fewer private coding messages (12 of 15, not 15) and stopped more harmless lines about people (5 of 27, not 2). So we did not keep it.

## Four clean tests before that

A different AI model wrote each set. Each was run once, before any fix for it, on the version of that hour. The fourth also picked the best of three versions, so it is a little less clean.

| New messages, run once | Private ones caught | False alarms |
|---|---|---|
| 60 everyday messages | 26 of 30 | 3 of 30 |
| 40 from four made-up office workers in the Philippines, 16 of them in Taglish | 19 of 20 | 6 of 20 |
| 60 more, half in English and half in Taglish | 23 of 30 | 6 of 30 |
| 80 more, 50 of them in Taglish or Tagalog | 33 of 40 | 6 of 40 |
| **Together** | **101 of 120** | **21 of 120** |

In the third set, all 15 private English messages were caught, but only 8 of the 15 Taglish ones, so we trained on 68 more sentences, most of them in Taglish. The fourth set compared three versions, and we kept the best one:

| Fourth set | Private English | Private Taglish | False alarms |
|---|---|---|---|
| Before that training | 13 of 15 | 15 of 25 | 8 of 40 |
| After, the version we kept | 13 of 15 | 20 of 25 | 6 of 40 |

Picking the best of three makes the last number a little too good. It also cost us something: our own first test went from 24 to 22 of 25. One of the misses in the third set held a password. Passwords like that are now found by an exact rule. After all fixes the four sets give 108 of 120 and 15 of 120, but by then we had seen them.

## From message to case

Catching a message is only half of the job, so 20 made-up scenarios follow it all the way. `npm run scenarios` runs the real checker, and `tests/test_scenarios.py` sends its results through the server. We wrote them before the last fixes, but we also wrote the checker, so this is a check, not proof.

| | Before the last fixes | Now |
|---|---|---|
| Private messages held | 12 of 12 | 12 of 12 |
| Harmless messages stopped | 1 of 8 | 0 of 8 |
| Safe copies that hid everything they should | 12 of 12 | 12 of 12 |
| Safe copies that still had words to send | 9 of 12 | 8 of 12 |
| Cases with a rank and an owner who can act | 6 of 12 | 12 of 12 if the employee answers, 6 of 12 if they skip the question |

In a browser on this laptop, a normal message takes about 30 ms to check. A message of 200 sentences takes 2 to 4 seconds, and about 15 ms after a small edit.
