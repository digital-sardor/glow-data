import { ActionLink } from "../../components/ui";

export function PassportLink({ clientId }: { clientId: string }) {
  return (
    <div data-medical="passport-link">
      <ActionLink href={"/medical/passport/" + clientId} icon="course">
        Паспорт процедур
      </ActionLink>
    </div>
  );
}
