import { useRef } from "react";

import { Page, Section } from "../../components/page";
import type { MeResponse } from "../../lib/api";
import { useMe } from "../../lib/queries";
import { NumberSearch } from "./NumberSearch";
import { OwnedNumbers } from "./OwnedNumbers";

export interface NumbersPageProps {
  me: MeResponse;
}

export function NumbersPage({ me }: NumbersPageProps) {
  // The shell hands over the account it loaded; the live query keeps the list
  // current the moment a number is added or released.
  const numbers = useMe().data?.numbers ?? me.numbers;
  const areaCode = useRef<HTMLInputElement>(null);

  return (
    <Page title="Numbers" description="The phone numbers your line answers and calls from.">
      <div className="flex flex-col gap-6">
        <Section
          title="Your numbers"
          description="Your agent answers every number here. Calls go out from the default caller ID unless you pick another."
        >
          <OwnedNumbers numbers={numbers} focusWhenRowsEnd={areaCode} />
        </Section>
        <Section
          title="Get a number"
          description="Search available US numbers by area code. Add an optional pattern to find something memorable."
        >
          <NumberSearch areaCodeRef={areaCode} />
        </Section>
      </div>
    </Page>
  );
}
