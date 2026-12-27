import { expect, test, type Page } from "@playwright/test";

function attachErrorTrackers(page: Page): {
  consoleErrors: string[];
  pageErrors: string[];
} {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });

  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  return { consoleErrors, pageErrors };
}

test.describe("TeachBack E2E Suite", () => {
  test("completes full Recursion misconception -> patch -> mastery recovery -> Markdown export loop", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorTrackers(page);

    await page.goto("/");

    await expect(page.getByText("TeachBack", { exact: true })).toBeVisible();
    await expect(page.getByText("Deterministic Engine")).toBeVisible();

    // Launch Recursion & Base Cases 1-click demo
    await page
      .getByRole("button", { name: /^Start Recursion & Base Cases$/i })
      .click();

    await expect(page.locator('[data-testid^="graph-node-"]')).toHaveCount(6);
    await expect(page.getByText("6 Unverified")).toBeVisible();

    // Teach flawed explanation
    await page
      .getByRole("button", { name: /Fill Flawed Explanation/i })
      .click();
    await page.getByRole("button", { name: /Teach Apprentice/i }).click();

    await expect(
      page.getByTestId("taught-rules-ledger").getByText("1 Flawed"),
    ).toBeVisible();

    // Switch to Exam tab and run Attempt #1
    await page.getByRole("tab", { name: /Exam/i }).click();
    await page
      .getByRole("button", { name: /Run Constrained Exam \(Attempt #1\)/i })
      .click();

    const examCallout = page.getByTestId("exam-next-step-callout");
    await expect(examCallout).toContainText("Misconception Autopsy Ready");
    await expect(
      page.getByRole("button", { name: /^Attempt #1 · /i }),
    ).not.toContainText("100%");

    // Open Misconception Autopsy & inspect Mental Model Diff
    await examCallout
      .getByRole("button", { name: /Open Misconception Autopsy/i })
      .click();

    await expect(page.getByText("Your Exact Quote").first()).toBeVisible();
    await expect(
      page.getByText("How Your Apprentice Broke").first(),
    ).toBeVisible();

    // Click Patch This Gap -> returns to Teach tab with focus banner
    await page
      .getByRole("button", { name: /Patch This Gap/i })
      .first()
      .click();

    await expect(page.getByRole("tab", { name: /^Teach/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByText(/Patching Prerequisite:/i)).toBeVisible();

    // Submit patch explanation -> Re-Test callout appears
    await page.getByRole("button", { name: /Fill Patch Explanation/i }).click();
    await page.getByRole("button", { name: /Teach Apprentice/i }).click();

    const patchCallout = page.getByTestId("patch-recorded-callout");
    await expect(patchCallout).toContainText(
      "Patch Recorded — Re-Test Your Apprentice",
    );

    await patchCallout
      .getByRole("button", { name: /Re-Test Apprentice Now/i })
      .click();

    // Run Attempt #2 Re-Test -> 100% Pass + positive Mastery Delta
    await page
      .getByRole("button", { name: /Re-Test Apprentice \(Attempt #2\)/i })
      .click();

    await expect(examCallout).toContainText(
      "Apprentice Passed 100% — Mental Model Verified",
    );
    await expect(page.getByTestId("exam-mastery-delta")).toContainText(
      /\+\d+%/,
    );

    // View Mastery Dashboard & trigger Markdown Audit export
    await examCallout
      .getByRole("button", { name: /View Mastery Dashboard/i })
      .click();

    await expect(page.getByTestId("kpi-verification-alignment")).toContainText(
      "Mental Model Verified",
    );
    await expect(page.getByTestId("attempt-bar-1")).toBeVisible();
    await expect(page.getByTestId("attempt-bar-2")).toContainText("100%");

    const downloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: /Download Markdown Audit \(\.md\)/i })
      .click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(
      "teachback-recursion-base-cases-audit.md",
    );

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("builds custom Binary Search DAG with textbook excerpt and restores across reload", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorTrackers(page);

    await page.goto("/");

    await page.getByLabel("Topic to teach").fill("Binary Search");
    await page.getByRole("button", { name: /Add Textbook Excerpt/i }).click();
    await page
      .getByLabel(/Optional Textbook \/ Notes Excerpt/i)
      .fill(
        "Binary search checks the midpoint of a sorted array and discards half of the remaining bounds on every step.",
      );
    await page
      .getByRole("button", { name: /Build Prerequisite Graph/i })
      .click();

    await expect(
      page.locator('[data-testid^="graph-node-"]').first(),
    ).toBeVisible();
    expect(
      await page.locator('[data-testid^="graph-node-"]').count(),
    ).toBeGreaterThanOrEqual(4);
    await expect(page.getByText("Naive Apprentice").first()).toBeVisible();
    await expect(page.getByText("Binary Search").first()).toBeVisible();

    // Reload and verify restoration from localStorage
    await page.reload();

    await expect(page.getByText("Deterministic Engine")).toBeVisible();
    await expect(
      page.locator('[data-testid^="graph-node-"]').first(),
    ).toBeVisible();
    await expect(page.getByText("Binary Search").first()).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("preserves mobile 390x844 layout without horizontal overflow and serves true HTTP 404 recovery", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorTrackers(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await page
      .getByRole("button", { name: /^Start Newton's 3rd Law & Motion$/i })
      .click();

    await expect(
      page.getByRole("button", { name: /Teach Apprentice/i }),
    ).toBeVisible();
    await expect(page.locator("#teach-explanation-input")).toBeVisible();

    const dimensions = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(
      dimensions.innerWidth + 2,
    );

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);

    // Verify true HTTP 404 route and workspace link recovery
    const notFoundResponse = await page.goto("/nonexistent-concept-route");
    expect(notFoundResponse?.status()).toBe(404);

    await expect(
      page.getByRole("heading", { name: "404 — Concept Not Found" }),
    ).toBeVisible();

    await page
      .getByRole("link", { name: /Return to TeachBack Workspace/i })
      .click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText("TeachBack", { exact: true })).toBeVisible();

    const unexpectedNon404Errors = consoleErrors.filter(
      (msg) => !msg.includes("404 (Not Found)"),
    );
    expect(unexpectedNon404Errors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("opens accessible 30-Second Judge Tour modal, traps Tab/Escape, and launches Recursion demo", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorTrackers(page);

    await page.goto("/");

    const tourTrigger = page.getByRole("button", { name: /Judge Tour \(30s\)/i });
    await tourTrigger.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("heading", { name: "30-Second Judge Walkthrough" }),
    ).toBeVisible();

    // Cycle Tab through the dialog buttons and verify focus never leaves the modal
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press("Tab");
      const activeInsideDialog = await page.evaluate(() => {
        const dlg = document.querySelector('[role="dialog"]');
        return Boolean(dlg && dlg.contains(document.activeElement));
      });
      expect(activeInsideDialog).toBe(true);
    }

    // Pressing Escape closes modal and restores focus to trigger button
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    const triggerFocusedAfterEscape = await page.evaluate(() => {
      const btn = document.activeElement;
      return Boolean(btn?.textContent?.includes("Judge Tour (30s)"));
    });
    expect(triggerFocusedAfterEscape).toBe(true);

    // Re-open and launch the 30-Second Recursion Demo directly from modal
    await tourTrigger.click();
    await dialog
      .getByRole("button", { name: /Start 30-Second Demo \(Recursion\)/i })
      .click();

    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("button", { name: /Teach Apprentice/i }),
    ).toBeVisible();
    await expect(page.locator('[data-testid^="graph-node-"]')).toHaveCount(6);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("previews Completed Recovery (+67% Delta) preset on Dashboard and serves /opengraph-image PNG", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorTrackers(page);

    await page.goto("/");

    await page
      .getByRole("button", {
        name: /Preview Completed Recovery \(\+67% Delta\)/i,
      })
      .click();

    await expect(page.getByRole("tab", { name: /Dashboard/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByTestId("kpi-mastery-delta")).toContainText("+67%");
    await expect(page.getByTestId("kpi-verification-alignment")).toContainText(
      "Mental Model Verified",
    );
    await expect(page.locator('[data-testid^="graph-node-"]')).toHaveCount(6);

    // Check OpenGraph PNG route directly against Next production server
    const ogResponse = await page.request.get("/opengraph-image");
    expect(ogResponse.status()).toBe(200);
    expect(ogResponse.headers()["content-type"]).toContain("image/png");
    const ogBody = await ogResponse.body();
    expect(ogBody.byteLength).toBeGreaterThan(1000);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
