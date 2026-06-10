import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "../../../messages/en.json";
import type { SlideComponent } from "@/lib/slides";

import { AnswerPanel } from "./AnswerPanel";

function renderPanel(component: SlideComponent, props: Partial<Parameters<typeof AnswerPanel>[0]> = {}) {
  const onSubmit = props.onSubmit ?? vi.fn();
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <AnswerPanel
        component={component}
        answered={props.answered ?? false}
        disabled={props.disabled ?? false}
        onSubmit={onSubmit}
      />
    </NextIntlClientProvider>,
  );
  return onSubmit;
}

const singleChoice: SlideComponent = {
  id: "q",
  type: "single_choice",
  x: 0,
  y: 0,
  w: 100,
  h: 100,
  options: ["Red", "Blue"],
};

describe("AnswerPanel", () => {
  it("submits the chosen index for a single-choice question", async () => {
    const onSubmit = renderPanel(singleChoice);
    await userEvent.click(screen.getByRole("button", { name: /Blue/ }));
    expect(onSubmit).toHaveBeenCalledWith(1);
  });

  it("submits a sorted index array for a multiple-choice question", async () => {
    const onSubmit = renderPanel({ ...singleChoice, type: "multiple_choice" });
    await userEvent.click(screen.getByRole("button", { name: /Blue/ }));
    await userEvent.click(screen.getByRole("button", { name: /Red/ }));
    await userEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(onSubmit).toHaveBeenCalledWith([0, 1]);
  });

  it("shows a confirmation once answered", () => {
    renderPanel(singleChoice, { answered: true });
    expect(screen.getByRole("status")).toHaveTextContent("Answer received!");
  });
});
