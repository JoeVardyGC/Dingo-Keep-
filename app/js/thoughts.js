// The app's own daily thoughts (values/strings.xml): a line, and a few words under it.
const THOUGHTS = [
  ["Embrace the moment and let your spirit soar.", "Every day is a fresh start—embrace it with **hope and courage**. Let each moment inspire you to grow and shine **brighter** than before."],
  ["Small steps still take you somewhere.", "You don’t need the whole staircase today. Take **one small step**, then another, and trust that **progress** adds up."],
  ["Begin where you are.", "Perfect conditions rarely arrive. Start with what you have, **right now**, and let the rest **find its way** to you."],
  ["Be gentle with yourself today.", "Rest isn’t a reward for finishing, it’s part of the work. **Breathe slowly**, drink some water, and let today be **enough**."],
  ["Curiosity is a kind of courage.", "Ask the question you’ve been holding back. **Wonder** opens more doors than certainty ever will."],
  ["Do one thing you’ve been putting off.", "That small task weighs more in your head than in your hands. Finish it, and **feel the lightness** that follows."],
  ["Quiet is where ideas grow.", "Step away from the noise for a few minutes. Your **best thoughts** often arrive when you stop chasing them."],
  ["You are allowed to change your mind.", "Growing means **outgrowing** old plans. Choose again, **without apology**, and keep walking."],
  ["Kindness costs nothing and travels far.", "A kind word today may be the **best part of someone’s week**. Offer it freely and watch it **come back around**."],
  ["Let go of what you can’t carry.", "Not every worry deserves a place in your day. Put down what isn’t yours and **hold on** to what **matters**."],
  ["Today is a blank page.", "Yesterday is written and tomorrow isn’t. Fill this page with **something you’ll be proud of**, even if it’s just a line."],
  ["Focus is a form of freedom.", "Choose **one thing** and give it your full attention. The world will wait, and you’ll **do it better**."],
  ["Make room for joy.", "Joy doesn’t need a reason or an occasion. Notice the **small good things**—warm light, a laugh, a good song—and **stay with them** a moment."],
  ["Your pace is the right pace.", "Comparison steals the joy from your own road. Keep going at **the speed you can sustain**, and you’ll **get there**."],
  ["Mistakes are proof you’re trying.", "Each stumble teaches something a smooth path can’t. **Learn it**, thank it, and **try again**."],
  ["Listen more than you speak.", "Understanding begins with **attention**. Ask, wait, and really hear the answer."],
  ["Gratitude turns enough into plenty.", "Name three things you’re **thankful for** right now. Notice how the day feels **different** afterwards."],
  ["Write it down before it slips away.", "A thought on paper is a thought you can **return to**. Capture it now and **shape it later**."],
  ["Courage is feeling it and going anyway.", "Fear is not a stop sign, only a **signal that this matters**. Take the next step **with it beside you**."],
  ["Nothing grows without a little patience.", "Seeds don’t hurry, and neither must you. **Keep tending** what you care about and **trust the season**."],
  ["Choose progress over perfect.", "Done and imperfect beats perfect and unfinished. **Ship the draft**, then make it better."],
  ["The best view comes after the climb.", "The hard stretch is **building the strength** for what’s ahead. Keep your eyes on **the horizon**."],
  ["Look up from the screen for a moment.", "The room, the window, the sky: **they’re all still there**. Give your eyes and your mind a **short, real break**."],
  ["You’ve handled hard days before.", "Remember the ones you got through. You are **more capable** than today’s worry says, and **tomorrow** is another chance."],
  ["Share what you know.", "Your experience is someone else’s **shortcut**. Teach, explain, or simply **say it out loud**; it helps you too."],
  ["Spend time on what lasts.", "Attention is the **most valuable thing** you have. Give it to **people and work** that will still matter next year."],
  ["Start before you feel ready.", "Readiness is usually a **feeling that follows action**, not one that comes before it. **Begin**, and let confidence catch up."],
  ["Let today be simple.", "Not everything needs to be optimised. Do **a few things well**, leave space around them, and call that a **good day**."],
  ["Be the calm in the room.", "You can’t control every wave, but you can **choose how you meet it**. A steady breath is **contagious**."],
  ["Make something, however small.", "A sentence, a sketch, a tidy shelf. **Creating** reminds you that you can **change the world around you**, even a little."],
];
/** One a day, the same one the phone shows. */
export function thoughtFor(d = new Date()) {
  const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  return THOUGHTS[day % THOUGHTS.length];
}
