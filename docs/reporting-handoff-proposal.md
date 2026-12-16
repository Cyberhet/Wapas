# Carry reporting acknowledgements into the recovery case

**Status:** Draft proposal for `ThatKJ/Wapas:main`.

## Problem

Start recovery shows users how to contact their bank, call 1930, and use the cybercrime portal. The checklist records which steps the user marked as done. Users record acknowledgement details elsewhere in the recovery workspace.

## Proposed change

- Add **Save acknowledgement** beside the relevant reporting actions. Offer manual entry and pasting a receipt first. For screenshots, reuse the on-device text reader to suggest values and show editable results.
- Keep the bank complaint reference and the 1930 or portal acknowledgement separate. Ask the user to confirm each reference and timestamp. Use the confirmed values when they continue to the recovery case.
- Carry the confirmed details into a new case or offer to add them to an existing case without silently replacing its facts. If two records disagree, use the existing evidence comparison flow.
- Show the next follow-up based on the case facts. Users can skip an acknowledgement they do not have.

## Acceptance checks

- Marking a checklist step or opening an official channel does not record a confirmed reporting time.
- A user can enter a bank receipt and a portal acknowledgement, verify both values, and see the right details carried into the draft case.
- Invalid or incomplete results stay editable. Existing cases, the 1930 link, and English and Hindi flows still work.
- With a synthetic case, measure how many users find the right reporting channel and save the right reference within five minutes. Record the baseline and the new flow separately.
