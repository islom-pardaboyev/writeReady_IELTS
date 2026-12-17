# Repeated exam questions

## Why

A question that comes up again in a real exam is the most useful one to practise.
Today it is refused as a duplicate: the bank copy keeps its old date, gets no
"New" label, is rarely picked, and stays hidden if it was archived.

## What changes

**Still one copy of each question.** A repeat is recorded on the existing one as
`appearedAt`: the exam date, or today when there is no date. A later date
replaces an earlier one, never the other way round.

**Recent again.** `appearedAt` counts towards the question's age, next to
`createdAt` and `activatedAt`. So it gets the "New" label for 14 days from that
date and is favoured by the picker. An exam from months ago does not make it new.

**Back from the archive.** Recording a repeat makes an archived question active.
The active limit then applies as usual.

**Returns to students who wrote it** when both are true:

- it appeared after they last wrote it
- they wrote it more than 30 days ago

It then counts as not written, and Mock, Practice and Quick show: "This appeared
in the exam again. You last wrote it on 3 August." After they write it again, the
normal rule applies.

## Where a repeat is recorded

- **Telegram bot.** An exact match with a bank question sends a preview, also
  when the post has no date. Tapping a publish button records the repeat and
  adds it to the reports site, as now. Skip records nothing.
- **Admin → Prompts.** Adding a question that is already in the list asks "Mark
  it as appeared again today?" instead of showing an error.

## Not included

- Questions that are only alike (some words changed) work as they do now.
- No history of every appearance. The reports site already keeps that.
- Past duplicates that were skipped are not restored.
- The reports site does not change.

## Approaches

1. **Record the repeat on the existing question** (picked). One copy, and the
   record of who wrote it is kept.
2. **Add a second copy.** Simple, but the bank fills with duplicates and students
   who wrote it get it again as if it were new.
3. **A manual button only.** Small, but easy to forget.

For students who wrote it: keeping the old rule was the other choice. Letting it
return was picked, so people near their exam practise what has just come up.

## Checking it

Scratchpad scripts for the date and picker rules, fake data for the bot and admin
screens. Nothing is published to live Firestore. Real Telegram stays unchecked
until you try it.
