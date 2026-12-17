import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { joinDraft, keepJoinDraft } from "../auth/joinReturn";
import { JoinAgreement, LegalShort } from "./LegalLinks";
import { PrivacyPage } from "./PrivacyPage";
import { TermsPage } from "./TermsPage";

function page(element: React.ReactElement) {
  return render(<MemoryRouter>{element}</MemoryRouter>);
}

/** Every mention of the contact address is the same mail link. */
function expectContactLinks() {
  const links = screen.getAllByRole("link", { name: "founderscircleteam@gmail.com" });
  expect(links.length).toBeGreaterThan(0);
  for (const link of links) expect(link.getAttribute("href")).toBe("mailto:founderscircleteam@gmail.com");
}

describe("Legal pages", () => {
  afterEach(() => sessionStorage.clear());

  it("the privacy policy says what's public and that Trove isn't part of CWRU", () => {
    page(<PrivacyPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeTruthy();
    expect(screen.getByText("The shelf is public.")).toBeTruthy();
    expect(
      screen.getByText(/not part of, run by or endorsed by Case Western Reserve University/),
    ).toBeTruthy();
    expect(document.getElementById("delete")).toBeTruthy();
    expect(screen.getByText(/^Updated December 2026$/)).toBeTruthy();
    expect(screen.queryByText(/To decide/)).toBeNull();
    expectContactLinks();
    expect(document.title).toBe("Privacy Policy · Trove");
  });

  it("the terms keep messages inside a checkout and give the contact address", () => {
    page(<TermsPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Terms of Use" })).toBeTruthy();
    expect(screen.getByText("Messages exist only inside a checkout.")).toBeTruthy();
    expect(screen.getByText(/You must be 16 or older to join/)).toBeTruthy();
    expect(screen.getByText(/courts of Cuyahoga County, Ohio/)).toBeTruthy();
    expect(screen.queryByText(/To decide/)).toBeNull();
    expectContactLinks();
    // The switch: this page current, the other a link.
    const terms = within(screen.getByRole("navigation", { name: "Terms and privacy" }));
    expect(terms.getByText("Terms of Use").getAttribute("aria-current")).toBe("page");
    expect(terms.getByRole("link", { name: "Privacy Policy" }).getAttribute("href")).toBe("/privacy");
  });

  it("joining is the yes: one line under Create account, with both pages linked in the same tab", () => {
    page(<JoinAgreement />);
    expect(screen.getByText(/By joining you agree to the/)).toBeTruthy();
    const terms = screen.getByRole("link", { name: "Terms of Use" });
    expect(terms.getAttribute("href")).toBe("/terms");
    expect(terms.getAttribute("target")).toBeNull();
    expect(screen.getByRole("link", { name: "Privacy Policy" }).getAttribute("href")).toBe("/privacy");
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("the quiet places say just Terms and Privacy", () => {
    page(<LegalShort />);
    expect(screen.getByRole("link", { name: "Terms" }).getAttribute("href")).toBe("/terms");
    expect(screen.getByRole("link", { name: "Privacy" }).getAttribute("href")).toBe("/privacy");
  });

  it("a join form's fields are kept for coming back, never the password", () => {
    keepJoinDraft({
      firstName: "Ingrid",
      lastName: "Solberg",
      email: "ingrid@example.com",
      affiliations: ["current_student", "alumni"],
      neither: false,
    });
    expect(joinDraft()).toEqual({
      firstName: "Ingrid",
      lastName: "Solberg",
      email: "ingrid@example.com",
      affiliations: ["current_student", "alumni"],
      neither: false,
    });
    expect(sessionStorage.getItem("trove_join_draft")).not.toMatch(/password/);
    keepJoinDraft(null);
    expect(joinDraft()).toEqual({ firstName: "", lastName: "", email: "", affiliations: [], neither: false });
  });
});
