import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Player } from "./Player";

describe("Player", () => {
  it("renders the session code", () => {
    render(<Player code="ABC123" />);
    expect(screen.getByText(/Code:/)).toBeInTheDocument();
    expect(screen.getByText(/ABC123/)).toBeInTheDocument();
  });
});
