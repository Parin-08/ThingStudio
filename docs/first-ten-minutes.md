# The first ten minutes

The first 10 minutes of a user's encounter with ThingStudio are the most vital: getting from the site (or an
install) to a flow running on a board decides whether someone stays. Treat that path as the product. It covers the
landing page, `/setup` (writing firmware, installing the runtime), connecting in the editor, and the first deploy.

Mike, 2026-11-30, after setting up a Pico W and an ESP32-C3 from `/setup`.

- **Every step names the next one, where the user is looking.** A step people miss gets a dialog with a button that
  does it (Install runtime after writing an ESP image), not a line at the foot of the page.
- **Instructions are never grey.** Grey and small text read as "you can skip this". Use them for labels, stamps
  and file names only. Something the user has to do, or know before an irreversible step, is full colour or the
  warning style.
- **Recovery steps in the order that usually works.** The cheapest first: unplug and plug back in, then boot mode,
  then drivers.
- **Advice must work for every board that can produce the message.** If the code can't tell two cases apart (stock
  MicroPython or a ThingStudio image with the runtime built in), name both. Don't send people to a fix that can't
  work for them.
- **Test it as a newcomer would.** Start from a blank or wiped board on real hardware, through `/setup` and the
  editor, with the images a user would get. Anything you had to do that the page didn't say is a bug in the page:
  fix it in the same change, and add it to the FAQ or debugging page if it's a board quirk.
- **Measure it only with requests the page already needs.** No request made just to be counted
  (`docs/working-notes/count-boards-reached-briefing.md`).
