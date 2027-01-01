# The published guides behind the rank

AfterPaste ranks a case with written rules. We looked for published guides, so the rules are not only our opinion. We read these on January 1, 2027.

**No guide gives every kind of data one fixed level.** Each one says it depends on the data, the person and where it went. So the levels below are our sample rules. None of these organizations reviewed them, and AfterPaste is not certified.

| Guide | What it says | What we take from it |
|---|---|---|
| **ISO/IEC 27001**, the international standard for managing information security. [Google Cloud](https://cloud.google.com/security/compliance/iso-27001) and [AWS](https://aws.amazon.com/compliance/iso-certified/) say they are certified for it. | Control 5.12: information is classified by "the information security needs of the organization" ([text published by Atlassian](https://developer.atlassian.com/platform/forge/iso-27001-responsibilities/)) | Each company sets its own levels. Ours are only a start, and the analyst can change every rank. |
| [NIST SP 800-122](https://nvlpubs.nist.gov/nistpubs/legacy/sp/nistspecialpublication800-122.pdf#page=18), United States, 2010 | Three levels of harm: limited, serious, and severe or catastrophic | Low, Medium and High use these harm words |
| [Google Sensitive Data Protection](https://docs.cloud.google.com/sensitive-data-protection/docs/sensitivity-risk-calculation) | Card numbers and some national ID numbers are High. It keeps how sensitive data is apart from how exposed it is. | A card or ID number starts at High. The rank asks two things: what was it, and where did it go? |
| [ENISA breach severity method](https://www.enisa.europa.eu/sites/default/files/publications/Data%20breach%20severity%20methodology_1.0.pdf#page=9), European Union, 2013 | Looks at the kind of data, how easily a person can be recognized, and what happened. It flags more than 100 people. | The first health step asks if the text could show who the person is. 100 or more contacts count as more serious. |
| [EDPB Guidelines 9/2022](https://www.edpb.europa.eu/system/files/documents/2023-04/edpb_guidelines_202209_personal_data_breach_notification_v2.0_en.pdf#page=26), European Union, 2023 | "a breach can have a severe impact on even one individual" | One person's health note is High. It does not need a long list. |

## Where we differ

- Google puts an email address or a phone number at Moderate. We start it at Low, because we rank one message, not a whole database. Ten or more, or a personal account, raises it.
- ENISA works out a number. We don't, because we can't know who saw the message or who could recognize the person. An exact number would hide that.
- We could not open the full ISO standard, which is sold, or ISO's own page about it.

## What does not change the rank

- **The tool's terms.** They change the steps. If the search fails, the case says the terms are not confirmed and adds a step to read them. Until January 1 a failed search raised the rank, which was wrong: it says nothing about the harm.
- **How sure we are.** It has its own line on the case.
