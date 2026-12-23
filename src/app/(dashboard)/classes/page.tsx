import type { Metadata } from "next";
import { ClassListForm } from "@/components/organisms/ClassListForm";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { data } from "@/data";
import { updateClassesAction } from "@/features/organisation/actions";
import { requirePage } from "@/features/session";

export const metadata: Metadata = { title: "Class list" };

export default async function ClassesPage() {
  await requirePage("classes.manage");
  const classes = await data.classes.list();
  return (
    <ListPageTemplate title="Class list" description="Every campus uses these classes. A child leaves a class on the birthday they reach the up to age.">
      <ClassListForm classes={classes.map(({ id, name, fromAge, upToAge }) => ({ id, name, fromAge, upToAge }))} save={updateClassesAction} />
    </ListPageTemplate>
  );
}
