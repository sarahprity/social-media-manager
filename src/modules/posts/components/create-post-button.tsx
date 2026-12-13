import { Button } from "@/src/shared/components";
import { PlusIcon } from "@/src/shared/components/icons";

export function CreatePostButton() {
  return (
    <Button title="Demo action">
      <PlusIcon className="h-4 w-4" />
      Create post
    </Button>
  );
}
