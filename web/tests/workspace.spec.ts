import { test, expect } from "@playwright/test";

test("structured writing, template separation, persistence, and honest build failure", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Writing desk." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "+ New book", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Book title", exact: true })
    .fill("My bilingual book");
  await page
    .getByRole("textbox", { name: "Book content", exact: true })
    .fill("سلام — 50% of {an idea} & more.");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("status").first()).toHaveText(
    "All changes saved",
  );
  await page.reload();
  await page.getByRole("button", { name: /My bilingual book/ }).click();
  await expect(
    page.getByRole("textbox", { name: "Book content", exact: true }),
  ).toContainText("سلام");
  await page
    .getByRole("button", { name: "Generated ConTeXt", exact: true })
    .click();
  await expect(page.locator(".cm-content")).toContainText("\\letterpercent{}");
  await expect(page.locator(".cm-content")).toContainText("\\starttext");
  await page.getByRole("button", { name: /Template studio/ }).click();
  const setup = page.getByRole("textbox", {
    name: "Template setup",
    exact: true,
  });
  await setup.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(
    "\\setuppapersize[A4]\n\\setupbodyfont[12pt]\n",
  );
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("status").first()).toHaveText(
    "All changes saved",
  );
  await page.getByRole("button", { name: /Writing Books/ }).click();
  await page
    .getByRole("button", { name: "Generated ConTeXt", exact: true })
    .click();
  await expect(page.locator(".cm-content")).toContainText(
    "\\setuppapersize[A4]",
  );
  await expect(page.locator(".cm-content")).toContainText("سلام");
  await page.getByRole("button", { name: "Build PDF ↗", exact: true }).click();
  await expect(page.locator(".build-message")).toContainText(
    "CONTEXT_LAB_IMAGE",
  );
  expect(errors).toEqual([]);
});

test("source books and skills can be edited without converting raw TeX", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "New source book", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Book title", exact: true })
    .fill("MetaFun study");
  const content = page.getByRole("textbox", {
    name: "ConTeXt content",
    exact: true,
  });
  await content.click();
  await page.keyboard.insertText(
    "\\startMPcode\ndraw fullcircle scaled 2cm;\n\\stopMPcode",
  );
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("status").first()).toHaveText(
    "All changes saved",
  );
  await page.reload();
  await page.getByRole("button", { name: /MetaFun study/ }).click();
  await expect(
    page.getByRole("textbox", { name: "ConTeXt content", exact: true }),
  ).toContainText("draw fullcircle scaled 2cm;");
  await page.getByRole("button", { name: /Skills Instructions/ }).click();
  await page.getByRole("button", { name: "+ New skill", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Skill name", exact: true })
    .fill("My template rules");
  await page
    .getByRole("textbox", { name: "INSTRUCTIONS", exact: true })
    .fill("Keep the author’s voice and verify every build.");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("status").first()).toHaveText(
    "All changes saved",
  );
  await expect(
    page.getByText("AI connections are not available yet."),
  ).toBeVisible();
});

test("writing layout fits a narrow viewport in both interface directions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Writing desk." }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.evaluate(() => (document.documentElement.dir = "rtl"));
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(
    page.getByRole("textbox", { name: "Book content", exact: true }),
  ).toBeVisible();
});
