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

test("images, references, and project export survive the writing workflow", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "+ New book", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Book title", exact: true })
    .fill("A book with figures");
  await page
    .getByRole("textbox", { name: "Book content", exact: true })
    .fill("An illustrated claim.");
  await page
    .getByRole("button", { name: "Books & sources", exact: true })
    .click();
  await page.getByRole("button", { name: "Add source", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Source title", exact: true })
    .fill("Research & evidence");
  await page
    .getByRole("textbox", { name: "Source author", exact: true })
    .fill("A. Writer");
  await page
    .getByRole("textbox", { name: "Source year", exact: true })
    .fill("2026");
  await page
    .getByRole("button", { name: "Insert citation in book", exact: true })
    .click();
  await expect(page.locator(".doc-citation")).toHaveText("[source]");
  await page
    .getByRole("button", { name: "Files & media", exact: true })
    .click();
  await page
    .getByLabel("Upload image", { exact: true })
    .setInputFiles({
      name: "test.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAgElEQVR4nO3aMQqDQBBA0Wzwit4hTVrFI2ibC6dLLxIewn/1LMxn2h3z9nrc2VMvcFUBWgFaAVoBWgFaAVoB2nT2wWdZ/7HHz/vYT83f/gIFaAVoBWgFaAVoBWgFaAVoBWgFaAVoBWgFaAVoBWij/0JYAVoBWgFaAVoBWgFaAdoX9bIF7fjvkEkAAAAASUVORK5CYII=",
        "base64",
      ),
    });
  await page.getByRole("button", { name: /test.png/ }).click();
  await page
    .getByRole("textbox", { name: "Figure caption", exact: true })
    .fill("A 50% image");
  await page
    .getByRole("button", { name: "Insert figure in book", exact: true })
    .click();
  await expect(page.locator(".doc-figure img")).toBeVisible();
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("status").first()).toHaveText(
    "All changes saved",
  );
  await page.reload();
  await page.getByRole("button", { name: /A book with figures/ }).click();
  await expect(page.locator(".doc-figure figcaption")).toHaveText(
    "A 50% image",
  );
  await expect(page.locator(".doc-citation")).toBeVisible();
  await page
    .getByRole("button", { name: "Generated ConTeXt", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Generated ConTeXt", exact: true }),
  ).toContainText(
    "\\footnote{A. Writer (2026). Research \\letterampersand{} evidence}",
  );
  await expect(
    page.getByRole("textbox", { name: "Generated ConTeXt", exact: true }),
  ).toContainText("\\externalfigure[");
  const downloaded = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export project", exact: true })
    .click();
  expect((await downloaded).suggestedFilename()).toBe(
    "context-lab-project.zip",
  );
});

test("template fonts attach to a separate Persian and emoji starter", async ({
  page,
}) => {
  // A minimal SFNT envelope tests storage/UI only; real glyphs are verified through LMTX separately.
  const font = Buffer.alloc(32);
  font.writeUInt32BE(0x00010000);
  font.writeUInt16BE(1, 4);
  font.write("cmap", 12);
  font.writeUInt32BE(28, 20);
  font.writeUInt32BE(4, 24);
  await page.goto("/");
  await page.getByRole("button", { name: /Template studio/ }).click();
  await page
    .getByLabel("Upload font", { exact: true })
    .setInputFiles({
      name: "Fixture Persian.ttf",
      mimeType: "font/ttf",
      buffer: font,
    });
  await expect(
    page
      .locator(".font-item strong")
      .filter({ hasText: "Fixture Persian.ttf" }),
  ).toBeVisible();
  await page
    .getByLabel("Upload font", { exact: true })
    .setInputFiles({
      name: "Fixture Emoji.ttf",
      mimeType: "font/ttf",
      buffer: font,
    });
  await expect(
    page.locator(".font-item strong").filter({ hasText: "Fixture Emoji.ttf" }),
  ).toBeVisible();
  await page
    .getByText("Persian + emoji starter (AdvancedKit)", { exact: true })
    .click();
  await page
    .getByLabel("Main Persian font", { exact: true })
    .selectOption({ label: "Fixture Persian.ttf" });
  await page
    .getByLabel("Emoji fallback font", { exact: true })
    .selectOption({ label: "Fixture Emoji.ttf" });
  await page
    .getByRole("button", { name: "Create Persian template", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Template name", exact: true }),
  ).toHaveValue("Persian book");
  await expect(page.locator(".font-item input:checked")).toHaveCount(2);
  await expect(
    page.getByRole("textbox", { name: "Template setup", exact: true }),
  ).toContainText("bidi=global,method=one");
  await expect(
    page.getByRole("textbox", { name: "Template setup", exact: true }),
  ).toContainText("fallbacks=labemoji");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("status").first()).toHaveText(
    "All changes saved",
  );
  await page.reload();
  await page.getByRole("button", { name: /Template studio/ }).click();
  await page.getByRole("button", { name: /Persian book/ }).click();
  await expect(page.locator(".font-item input:checked")).toHaveCount(2);
});
