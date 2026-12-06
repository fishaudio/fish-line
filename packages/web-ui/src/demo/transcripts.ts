import type { Line, TurnRole } from "./types";

type LineOptions = Omit<Line, "role" | "text">;

function line(role: TurnRole) {
  return (text: string, options: LineOptions = {}): Line => ({ role, text, ...options });
}

const agent = line("agent");
const user = line("user");
const tool = line("tool");
const human = line("human");

function markdown(...lines: string[]): string {
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// 1. Live call: Pacific Air reservations (the hero)
// ---------------------------------------------------------------------------

export const DELTA_BRIEF = markdown(
  "# Move my Friday flight to the weekend",
  "",
  "## Goal",
  "Call Pacific Air reservations and move my Friday evening flight to Saturday or Sunday. " +
    "A work commitment came up on Friday afternoon and I can no longer make the 6:15 PM " +
    "departure.",
  "",
  "## Booking",
  "- Flight: **PA402**, San Francisco (SFO) to New York (JFK)",
  "- Current departure: Friday at 6:15 PM",
  "- Record locator: **HX4PQL**",
  "- Passenger: Alex Chen",
  "- Fare: Main Cabin, with one checked bag already paid for",
  "",
  "## What I want",
  "1. A nonstop SFO to JFK flight on Saturday or Sunday, ideally landing before 9:00 PM " +
    "Eastern.",
  "2. Keep an **aisle seat**. I am in 14C today; the same seat or any aisle in the front " +
    "half of Main Cabin is fine.",
  "3. Keep the **checked bag** on the new flight at no extra cost.",
  "",
  "## Limits",
  "- You may accept a fare difference of **up to $75** without asking me.",
  "- Anything above $75: check with me first. Do not accept it on your own.",
  "- No connecting itineraries, no downgrade to Basic Economy, and no travel credit in " +
    "place of a rebooked seat.",
  "- Do not buy upgrades, extra legroom, or travel insurance.",
  "",
  "## What to collect before you hang up",
  "- The new confirmation code, or confirmation that HX4PQL is unchanged",
  "- New flight number, date, and departure time",
  "- Seat assignment",
  "- Total charged to the card on file, even if it is $0.00",
  "- Confirmation that the checked bag carried over",
  "",
  "## When to check with me",
  "- The fare difference is more than $75",
  "- There are two reasonable options and the trade-off is not obvious",
  "- The agent asks for something that is not in my profile",
  "- They want to cancel and rebook instead of changing the existing reservation",
  "",
  "## Tone",
  "Friendly and brief. Thank the agent by name. If the hold runs longer than 20 minutes, " +
    "hang up and let me know so I can try again later.",
);

/** The first two minutes of the live call. Offsets are pinned so the consults line up. */
export const DELTA_LINES: Line[] = [
  user(
    "Thank you for calling Pacific Air. For new reservations, press 1. " +
      "For existing reservations, press 2.",
  ),
  tool("Pressed 2 for existing reservations", { ms: 1800 }),
  tool("On hold — waiting for a representative", { ms: 16_000 }),
  user(
    "Thank you for holding. This is Renee with Pacific Air reservations. How can I help you today?",
    { atMs: 27_500 },
  ),
  agent(
    "Hi Renee, thanks for picking up. I'm calling on behalf of Alex Chen " +
      "to change an existing reservation.",
  ),
  user("Sure, I can help with that. What's the record locator?"),
  agent("It's HX4PQL, under the name Alex Chen."),
  user("Thank you. And can I get the SkyMiles number on the booking to verify the account?"),
  agent("One moment while I pull that up for you.", { atMs: 55_000, mark: "skymiles" }),
  agent("Thanks for waiting. The SkyMiles number is 9912345678.", { atMs: 65_000 }),
  user(
    "Perfect, that matches. I have flight PA402, San Francisco to JFK, this Friday at " +
      "6:15 PM, seat 14C with one checked bag. What would you like to change?",
  ),
  agent(
    "Alex has a work conflict on Friday. Is there a nonstop on Saturday or Sunday " +
      "with an aisle seat? He'd also like to keep the checked bag.",
  ),
  user("Let me check what's available. One moment."),
  user(
    "Okay, I have two options. Saturday at 8:40 AM with a $180 fare difference, or " +
      "Sunday at 12:00 PM with no change in fare. Both have aisle seats open.",
    { atMs: 96_500 },
  ),
  agent(
    "Thank you, Renee. Let me quickly confirm with Alex which one works better. " +
      "Can you stay on the line with me for a moment?",
    { atMs: 107_000 },
  ),
  user("Of course. I can hold both options for a few minutes."),
  agent("I appreciate it. This should not take long."),
];

// ---------------------------------------------------------------------------
// 2. Queued call: pharmacy refill
// ---------------------------------------------------------------------------

export const PHARMACY_BRIEF = markdown(
  "# Check on my prescription refill",
  "",
  "Call the pharmacy and find out whether my refill is ready for pickup.",
  "",
  "- Patient: Alex Chen, date of birth May 12, 1994",
  "- Ask what time it will be ready today and how late the pickup counter is open.",
  "- Ask for the copay amount.",
  "- If it is not ready yet, ask them to text me when it is.",
);

// ---------------------------------------------------------------------------
// 3. Bay Fiber bill negotiation
// ---------------------------------------------------------------------------

export const XFINITY_BRIEF = markdown(
  "# Lower my Bay Fiber internet bill",
  "",
  "## Goal",
  "My promotional rate ended and the bill jumped to **$89.99 a month**. Call Bay Fiber and " +
    "get it back down, ideally to $65 or less, without lowering the plan speed.",
  "",
  "## Account",
  "- Account holder: Alex Chen",
  "- Account number: 8155 30 004 1187342",
  "- Service address: 548 Market St, San Francisco, CA 94104",
  "- Current plan: 400 Mbps internet only",
  "",
  "## How to approach it",
  "1. Ask for the billing or loyalty team.",
  "2. Mention that I have been a customer for four years and that another provider is " +
    "offering 500 Mbps for $55 a month.",
  "3. Ask which promotions are open to existing customers.",
  "",
  "## Limits",
  "- Do not agree to a new contract, or to anything with an early termination fee, " +
    "without checking with me.",
  "- Do not add TV, mobile, or home security bundles.",
  "- Do not drop below 400 Mbps.",
  "",
  "## What to collect",
  "- The new monthly price and how long it lasts",
  "- Whether there is a contract or an early termination fee",
  "- The date the new price takes effect",
  "- A reference number for the change",
);

export const XFINITY_LINES: Line[] = [
  user(
    "Thank you for calling Bay Fiber. For billing and payments, press 1. " +
      "For technical support, press 2.",
  ),
  tool("Pressed 1 for billing", { ms: 1600 }),
  user(
    "To speak with an agent about your bill, please stay on the line. " +
      "Your estimated wait time is less than one minute.",
  ),
  tool("On hold — waiting for a representative", { ms: 12_000, flex: true }),
  user(
    "Thanks for holding, you've reached Bay Fiber billing. My name is Marcus. " +
      "Who do I have the pleasure of speaking with?",
  ),
  agent(
    "Hi Marcus. I'm calling on behalf of Alex Chen, the account holder. " +
      "I'd like to talk about the monthly internet rate.",
  ),
  user("Happy to help. Can you verify the account number and the service address?"),
  agent(
    "Sure. The account number is 8155 30 004 1187342, and the service address is " +
      "548 Market Street in San Francisco.",
  ),
  user(
    "Thank you, I have the account up. I see the bill went from $64.99 to $89.99 " +
      "last month when the promotion ended.",
  ),
  agent(
    "That's right. Alex has been a customer for four years, and another provider is " +
      "offering 500 megabits for $55 a month. What can you do to bring the rate back down?",
  ),
  user(
    "I understand. Let me see which loyalty offers are available on this account. " +
      "Can I place you on a brief hold?",
  ),
  agent("Of course, go ahead."),
  tool("On hold — Marcus is checking loyalty offers", { ms: 14_000 }),
  user(
    "Thanks for waiting. I can put the account back at $64.99 a month for the same " +
      "400 megabit plan. It comes with a 12-month price lock, and there's no contract.",
  ),
  agent("That sounds promising. Let me quickly confirm that with Alex. One moment, please.", {
    mark: "consult",
  }),
  user("Sure, take your time."),
  agent(
    "Thanks, Marcus. Before we accept, can you confirm there's no early termination fee " +
      "if Alex cancels during those 12 months?",
    { gapMs: 8500 },
  ),
  user(
    "Correct, there's no early termination fee. The price lock only guarantees the rate. " +
      "Alex can change plans or cancel at any time.",
  ),
  agent("Great. Then we'd like to accept the $64.99 rate with the 12-month price lock."),
  user(
    "Done. The new rate takes effect on the next billing cycle, which starts on the 18th. " +
      "Your reference number is XF-7731942.",
  ),
  agent(
    "Got it: $64.99 a month for 12 months, starting on the 18th, reference XF-7731942. " +
      "And nothing else on the plan changes?",
  ),
  user("Nothing else changes. Same speed, same equipment. Anything else I can help with?"),
  agent("No, that's everything. Thank you for your help, Marcus."),
  user("My pleasure. Thanks for being a Bay Fiber customer. Have a great day."),
];

// ---------------------------------------------------------------------------
// 4. Inbound: Mom (VIP), warm transfer
// ---------------------------------------------------------------------------

export const MOM_LINES: Line[] = [
  agent("Hello, you've reached Alex Chen's line. This is his assistant. Who's calling, please?"),
  user("Hi, it's his mom. Is Alex around? I wanted to ask him about dinner on Sunday."),
  agent(
    "Hi, Mrs. Chen! Good to hear from you. Alex is free right now, " +
      "so let me put you through. One moment.",
  ),
  user("Oh, wonderful. Thank you, dear."),
  tool("Warm transfer to (415) 555-0199 — connected", { ms: 9000 }),
  human("Hey Mom, it's me. What's up?"),
  user(
    "Hi, sweetheart. Are you still coming on Sunday? Your sister is bringing dessert, " +
      "so I need a head count.",
  ),
  human("Yes, I'll be there around five, and I'll bring the wine."),
  user("Perfect. See you Sunday. Love you!"),
];

// ---------------------------------------------------------------------------
// 5. Dentist reschedule
// ---------------------------------------------------------------------------

export const DENTIST_BRIEF = markdown(
  "# Reschedule my dental cleaning",
  "",
  "Call Dr. Patel's office and move my cleaning, currently **Thursday at 3:00 PM**.",
  "",
  "- Any weekday morning next week works; earlier in the week is better.",
  "- Keep it with Dr. Patel if possible.",
  "- Confirm there is no fee for rescheduling.",
  "- Ask them to send the new appointment to alex@example.com.",
);

export const DENTIST_LINES: Line[] = [
  user(
    "Good afternoon, thank you for calling Dr. Patel's office. This is Priya speaking. " +
      "How can I help you today?",
  ),
  agent(
    "Hi Priya. I'm calling on behalf of Alex Chen. He has a cleaning scheduled this " +
      "Thursday at 3:00 PM, and something came up, so he needs to move it.",
  ),
  user("Sure, I can help with that. Can I get his date of birth to pull up the chart?"),
  agent("Of course. It's May 12th, 1994."),
  user(
    "Thank you. I see it: Thursday at 3:00 PM with Dr. Patel. " +
      "When would he like to come in instead?",
  ),
  agent(
    "A weekday morning next week would be ideal, the earlier in the week the better. " +
      "Does Dr. Patel have anything open?",
  ),
  tool("On hold — Priya is checking the schedule", { ms: 10_000, flex: true }),
  user(
    "Thanks for waiting. Dr. Patel has two morning openings next week: Tuesday at 9:30 AM, " +
      "or Wednesday at 11:00 AM. Which would he prefer?",
  ),
  agent("Tuesday at 9:30 AM works great. Is there any fee for rescheduling?"),
  user(
    "No fee at all, since it's more than 24 hours ahead. I've moved him to next Tuesday " +
      "at 9:30 AM with Dr. Patel, and I've released the Thursday slot.",
  ),
  agent("Perfect. Could you send the updated appointment to alex@example.com?"),
  user(
    "Already done. He'll get a confirmation email in a few minutes " +
      "and a text reminder the day before.",
  ),
  agent("Thank you, Priya. That's everything. Have a good afternoon."),
  user("You too. Bye now."),
];

// ---------------------------------------------------------------------------
// 6. Inbound: courier asking for the gate code
// ---------------------------------------------------------------------------

export const COURIER_LINES: Line[] = [
  agent("Hello, you've reached Alex Chen's line. This is his assistant. How can I help?"),
  user(
    "Hey, this is Dan with Bay Parcel. I've got a package for Alex Chen at 548 Market, " +
      "but the gate's locked. Do you have the gate code?",
  ),
  agent("Thanks, Dan. Let me check whether I can share that. Give me just a moment.", {
    mark: "consult",
  }),
  user("Sure, but I can't wait long. I've got a full truck today."),
  agent(
    "I'm sorry, Dan. I can't reach Alex right now, and I'm not able to give out " +
      "the gate code without his okay. Can I take a message?",
    { gapMs: 4500 },
  ),
  user(
    "All right. Tell him I'll leave a notice on the gate. He can pick it up at the depot " +
      "on Bryant Street after 5:00 PM, or schedule a redelivery online.",
  ),
  agent(
    "Got it: a notice on the gate, pickup at the Bryant Street depot after 5:00 PM, " +
      "or a redelivery. Is there a tracking number I can pass along?",
  ),
  user("Yeah, it ends in 4471."),
  agent("Thank you, Dan. I'll make sure Alex gets the message. Have a good one."),
  user("You too."),
];

// ---------------------------------------------------------------------------
// 7. Taqueria reservation (Spanish)
// ---------------------------------------------------------------------------

export const TAQUERIA_BRIEF = markdown(
  "# Book a table at Taqueria La Paloma",
  "",
  "Call in Spanish and reserve a table for **four people this Friday at 7:30 PM**, " +
    "under the name Alex.",
  "",
  "- If 7:30 is taken, 7:00 or 8:00 PM is fine.",
  "- Ask for a table inside, away from the door if possible.",
  "- One guest is vegetarian: confirm they have vegetarian options.",
  "- Leave my callback number if they ask for one.",
);

export const TAQUERIA_LINES: Line[] = [
  user("Taquería La Paloma, buenas tardes. ¿En qué le puedo ayudar?"),
  agent(
    "Buenas tardes. Llamo de parte de Alex Chen. Quisiera reservar una mesa para " +
      "cuatro personas este viernes a las siete y media de la noche.",
  ),
  user(
    "Claro que sí, permítame revisar la agenda un momento. El viernes a las siete y media... " +
      "sí, todavía tenemos disponibilidad. ¿A nombre de quién sería la reservación?",
  ),
  agent("A nombre de Alex, por favor. ¿Sería posible una mesa adentro, lejos de la puerta?"),
  user(
    "Sí, con gusto. Le aparto una mesa en el salón, junto a la ventana. " +
      "¿Algo más que deba saber?",
  ),
  agent("Una persona del grupo es vegetariana. ¿Tienen opciones vegetarianas en el menú?"),
  user(
    "Por supuesto. Tenemos tacos de hongos, de nopales y de rajas con queso, " +
      "además de las quesadillas y la ensalada de la casa.",
  ),
  agent("Perfecto, muchas gracias. ¿Necesita un número de teléfono para la reservación?"),
  user("Sí, por favor, por si necesitamos comunicarnos con ustedes."),
  agent("Es el cuatro uno cinco, cinco cinco cinco, cero uno nueve nueve."),
  user(
    "Listo. Entonces queda confirmada la reservación: mesa para cuatro personas, este " +
      "viernes a las siete y media de la noche, a nombre de Alex. Les guardamos la mesa " +
      "quince minutos.",
  ),
  agent("Excelente. Muchas gracias por su ayuda y por su amabilidad. Que tenga muy buena tarde."),
  user("Gracias a usted. ¡Los esperamos el viernes!"),
];

// ---------------------------------------------------------------------------
// 8. Failed call: DMV
// ---------------------------------------------------------------------------

export const DMV_BRIEF = markdown(
  "# Ask the City Permit Office about a REAL ID appointment",
  "",
  "Call the City Permit Office and find the earliest REAL ID appointment at the San Francisco field office.",
  "",
  "- Any weekday before 10:00 AM works for me.",
  "- Ask which documents I need to bring.",
  "- If nobody picks up, do not leave a voicemail. I will try again another day.",
);

// ---------------------------------------------------------------------------
// 9. Inbound: car-warranty robocall
// ---------------------------------------------------------------------------

export const SPAM_LINES: Line[] = [
  agent("Hello, you've reached Alex Chen's line. This is his assistant. Who's calling?"),
  user(
    "This is an important message regarding your vehicle's extended warranty. Our records " +
      "show your coverage is about to expire. Press 1 to speak with a specialist.",
  ),
  agent(
    "Thanks, but Alex isn't interested in an extended warranty. " +
      "Please remove this number from your calling list.",
  ),
  user("This is your final courtesy notice. Press 1 now to avoid a lapse in coverage."),
  agent("No, thank you. I'm ending the call now. Goodbye."),
  tool("Screened as a likely robocall — not forwarded", { ms: 1200 }),
];

// ---------------------------------------------------------------------------
// 10. Browser self-test in the cloned voice
// ---------------------------------------------------------------------------

export const SELF_TEST_LINES: Line[] = [
  agent(
    "Hi Alex, this is your Fish Line assistant, speaking in your cloned voice. " +
      "How do I sound?",
  ),
  user("Whoa, that is a little uncanny. It really does sound just like me on the phone."),
  agent(
    "That's the idea. On calls I introduce myself as your assistant, and I use this voice " +
      "unless you pick the standard one.",
  ),
  user("Okay. And what do you say when someone asks who's calling?"),
  agent("I say I'm calling on behalf of Alex Chen, and then I get straight to the point."),
  user("Nice. And can you hear me clearly on your end? I'm on my laptop microphone."),
  agent(
    "Loud and clear. Your microphone and speakers are working well, " +
      "so you're all set to place calls.",
  ),
  user("Great, that's all I needed. Thanks!"),
];
