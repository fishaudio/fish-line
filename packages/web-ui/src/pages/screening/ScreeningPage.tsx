import { Alert, AlertDescription, AlertTitle } from "@fishaudio/design/alert";
import { Button } from "@fishaudio/design/button";
import { Skeleton } from "@fishaudio/design/skeleton";
import { useId } from "react";

import { Page, Section } from "../../components/page";
import { supportsRingThrough, type MeResponse } from "../../lib/api";
import { errorMessage } from "../../lib/format";
import { useInboundContext, useMe } from "../../lib/queries";
import { DoNotDisturb } from "./DoNotDisturb";
import { GreetingNote } from "./GreetingNote";
import { TransferNumber } from "./TransferNumber";
import { useInboundSave } from "./use-inbound-save";
import { VipContacts } from "./VipContacts";

export interface ScreeningPageProps {
  me: MeResponse;
}

function SwitchRowSkeleton() {
  return (
    <div aria-hidden="true" className="flex items-start justify-between gap-4">
      <div className="flex flex-1 flex-col gap-2 py-0.5">
        <Skeleton width={104} height={16} />
        <Skeleton height={12} rounded="4" className="max-w-[360px]" />
      </div>
      <Skeleton width={42} height={24} rounded="full" className="shrink-0" />
    </div>
  );
}

function NoteSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2">
      <Skeleton height={96} rounded="12" />
      <div className="flex items-center justify-between">
        <Skeleton width={56} height={12} rounded="4" />
        <Skeleton width={88} height={32} rounded="full" />
      </div>
    </div>
  );
}

// No ring-through switch here: whether the server offers one is only known once the contacts load.
function ContactsSkeleton() {
  return (
    <ul aria-hidden="true" className="rounded-fish-xl border border-semantic-v2-border-light">
      {[112, 148, 128].map((width, index) => (
        <li
          key={index}
          className="flex items-center gap-4 border-t border-semantic-v2-border-light px-4 py-3 first:border-t-0"
        >
          <div className="flex flex-1 flex-col gap-2 py-0.5">
            <Skeleton width={width} height={16} />
            <Skeleton height={12} rounded="4" className="max-w-[220px]" />
          </div>
          <Skeleton width={56} height={24} rounded="full" className="shrink-0 max-sm:hidden" />
        </li>
      ))}
    </ul>
  );
}

export function ScreeningPage({ me }: ScreeningPageProps) {
  // The shell hands over the account it loaded; the live query picks up a saved transfer number.
  const user = useMe().data?.user ?? me.user;
  const inbound = useInboundContext();
  const save = useInboundSave();
  const noteTitleId = useId();
  const context = inbound.data;
  const failed = inbound.isError && !context;

  return (
    <Page title="Screening" description="How your agent answers when someone calls your line.">
      {failed ? (
        <Alert variant="error" icon>
          {/* An alert title is not a page section, so it stays out of the heading outline. */}
          <AlertTitle role="presentation">Your screening settings could not be loaded</AlertTitle>
          <AlertDescription className="gap-1">
            <p>{errorMessage(inbound.error, "Check your connection and try again.")}</p>
            <Button
              variant="ghost"
              size="32"
              className="-ml-2"
              loading={inbound.isFetching}
              onClick={() => void inbound.refetch()}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-col gap-6" aria-busy={inbound.isPending}>
        {failed ? null : (
          <Section
            title="Do Not Disturb"
            description="Keep calls away from your phone while you are busy."
          >
            {context ? (
              <DoNotDisturb
                enabled={context.dnd_enabled}
                ringThrough={supportsRingThrough(context)}
                save={save}
              />
            ) : (
              <SwitchRowSkeleton />
            )}
          </Section>
        )}

        <Section
          title="Transfer number"
          description="Where your agent sends calls that should reach you."
        >
          <TransferNumber phone={user.personal_phone_e164} />
        </Section>

        {failed ? null : (
          <>
            <Section
              title={<span id={noteTitleId}>Greeting note</span>}
              description="Context your agent keeps in mind when it answers. Callers do not hear it word for word."
            >
              {context ? (
                <GreetingNote
                  note={context.custom_greeting_note}
                  labelledBy={noteTitleId}
                  save={save}
                />
              ) : (
                <NoteSkeleton />
              )}
            </Section>

            <Section
              title="VIP contacts"
              description={
                context && supportsRingThrough(context)
                  ? "People your agent recognises by number. Ring through sends the call straight to you, even during Do Not Disturb."
                  : "People your agent recognises by number and greets by name."
              }
            >
              {context ? (
                <VipContacts
                  contacts={context.vip_contacts}
                  ringThrough={supportsRingThrough(context)}
                  save={save}
                />
              ) : (
                <ContactsSkeleton />
              )}
            </Section>
          </>
        )}
      </div>
    </Page>
  );
}
