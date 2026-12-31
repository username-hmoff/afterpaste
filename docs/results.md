# Test results (Dec 31, 2026)

Trained on 543 made-up sentences and tested on others it never saw:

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

We used its misses to decide what to fix, so the second row is not a clean test. We looked at the other tests more than once while improving the checker. After later fixes the same 60 messages give 29 of 30 and 2 of 30, but by then we had seen them. ChatGPT also wrote 40 messages for the version before the matched pairs, after reading our code: 17 of 20 caught, 1 false alarm in 20, and 3 safe copies that still held something private. We used those to fix it. Expect lower results on real messages. These messages are not in this repo, because they contain text shaped like real keys.

## Three clean tests

A different AI model wrote each set without seeing our code or sentences. Each was run once, before any fix for it, on the version of that hour.

| New messages, run once | Private ones caught | False alarms |
|---|---|---|
| 60 everyday messages | 26 of 30 | 3 of 30 |
| 40 from four made-up office workers in the Philippines, 16 of them in Taglish | 19 of 20 | 6 of 20 |
| 60 more, half in English and half in Taglish | 23 of 30 | 6 of 30 |
| **Together** | **68 of 80** | **15 of 80** |

In the last set, all 15 private English messages were caught, but only 8 of the 15 Taglish ones. One of the misses held a password. Passwords like that are now found by an exact rule. After the fixes the three sets give 74 of 80 and 10 of 80, but by then we had seen them.

## From message to case

Catching a message is only half of the job, so 20 made-up scenarios follow it all the way. `npm run scenarios` runs the real checker, and `tests/test_scenarios.py` sends its results through the server. We wrote them before the last fixes, but we also wrote the checker, so this is a check, not proof.

| | Before the last fixes | Now |
|---|---|---|
| Private messages held | 12 of 12 | 12 of 12 |
| Harmless messages stopped | 1 of 8 | 0 of 8 |
| Safe copies that hid everything they should | 12 of 12 | 12 of 12 |
| Safe copies that still had words to send | 9 of 12 | 9 of 12 |
| Cases with a rank and an owner who can act | 6 of 12 | 12 of 12 if the employee answers, 6 of 12 if they skip the question |

In a browser on this laptop, a normal message takes about 30 ms to check. A message of 200 sentences takes 2 to 4 seconds, and about 15 ms after a small edit.
