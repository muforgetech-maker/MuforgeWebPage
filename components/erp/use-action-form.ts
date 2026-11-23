"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { idleState, type ActionState } from "@/lib/erp/form";

type Action = (state: ActionState, formData: FormData) => Promise<ActionState>;

type Options = {
  /** Clears the form after a successful save, for forms that stay on the page. */
  resetOnSuccess?: boolean;
  /**
   * Async work to do before the action runs, such as uploading the files a
   * document picker holds. It may add fields to the form data. Resolving to
   * false stops the submit, leaving whatever message it set on screen.
   */
  beforeSubmit?: (formData: FormData) => Promise<boolean>;
};

/**
 * useActionState without React's automatic form reset. A plain form action
 * clears every field once it settles, which wipes what someone typed when
 * the server sends back a validation error. Submitting through onSubmit
 * keeps the values; `action` stays on the form so it still posts before
 * hydration.
 */
export function useActionForm(action: Action, options: Options = {}) {
  const [state, formAction, actionPending] = useActionState(action, idleState);
  const [preparing, setPreparing] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const { resetOnSuccess = false, beforeSubmit } = options;

  useEffect(() => {
    if (resetOnSuccess && state.status === "success") formRef.current?.reset();
  }, [state, resetOnSuccess]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preparing || actionPending) return;
    // Read everything off the event now: it is recycled once this awaits.
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const formData = new FormData(event.currentTarget, submitter);

    if (beforeSubmit) {
      setPreparing(true);
      try {
        if (!(await beforeSubmit(formData))) return;
      } finally {
        setPreparing(false);
      }
    }
    startTransition(() => formAction(formData));
  }

  return {
    state,
    pending: actionPending || preparing,
    formProps: { ref: formRef, action: formAction, onSubmit, noValidate: true },
    errorFor: (name: string) => state.fieldErrors?.[name],
  };
}
