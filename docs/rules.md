# The rules behind the checker

ChatGPT researched how published guides judge private data. We turned that into eight rules. They guide the code, the training sentences and the tests. The examples are in [`checker/research.json`](../checker/research.json), and `npm test` runs every one of them, so a change that breaks a rule fails.

| Rule | Where it comes from | What the code does |
|---|---|---|
| A topic alone is not private: "What is lupus?" | Our own reading of the guides below: no person, no personal data | General questions pass. Study wording such as "homework" or "textbook" raises the bar for the model's guess. A clear clue, such as a person and an illness, still stops the message |
| A person linked to a private fact is private | NIST: "Organizations should also evaluate the sensitivity of the PII data fields when combined" | Word lists need two things in one sentence, a person and a fact. In a pasted record the lines count together |
| A job, a place and a schedule can show who it is | NIST: details can make someone "identifiable when combined with additional information" | The model can stop a message with no name in it. "Hide only the names" is not offered there |
| A list can show what its people have in common | ENISA scores the same list of names and phone numbers 1 if it comes from a supermarket, and 3 if it comes from a pharmacy for patients with diabetes | Names below words such as "recovery group" or "layoff" are private |
| A company secret is private without any person in it | ISO/IEC 27001, control 5.12: information is classified by "the information security needs of the organization" ([text published by Atlassian](https://developer.atlassian.com/platform/forge/iso-27001-responsibilities/)) | The model learns from bids, unreleased designs and deals. Words such as "bid" or "NDA" keep the whole sentence hidden |
| "Sample" or "fictional" helps, but clears nothing by itself | ChatGPT's review found this leak in our code | It does not count next to a contact, a first and last name, or "my client" |
| A real key or password is always stopped | [GitHub's guide](https://docs.github.com/en/code-security/tutorials/remediate-leaked-secrets/remediating-a-leaked-secret): treat a leaked key as used | Exact patterns, before the model. No "This is not private" button |
| Something already published is not private | NIST rates a contact list that is already public Low | "Published", "press release" or "on our website" makes a guess count less |

Sources: [NIST SP 800-122](https://nvlpubs.nist.gov/nistpubs/legacy/sp/nistspecialpublication800-122.pdf#page=18), sections 2 and 3, and [ENISA](https://www.enisa.europa.eu/sites/default/files/publications/Data%20breach%20severity%20methodology_1.0.pdf#page=18), annex example A3, both opened on January 1, 2027. ENISA scores go from 1 to 4. The rules are our own reading. None of these organizations reviewed them.
