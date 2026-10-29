import { test, expect } from "@playwright/test";

test("Start copy, in-stage tag creation and reload preserve an editable project", async ({ page }) => {
 await page.goto("/");
 await page.getByRole("button", {name:"New project",exact:true}).click();
 await page.getByLabel("New project name").fill("First template walkthrough");
 await page.getByRole("button",{name:"Create project",exact:true}).click();
 await expect(page.getByLabel("Current book")).toContainText("Start — my first book");
 await page.getByText("Start here · from a sample to your first PDF",{exact:true}).click();
 await expect(page.getByText("Compiler setup needed",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"2. Shape the design",exact:true}).click();
 await page.getByText("Create a tag for this file",{exact:true}).click();
 await page.getByLabel("File tag category name").fill("Audience");
 await page.getByLabel("New file tag name").fill("Teacher");
 await page.getByRole("button",{name:"Create tag and file version",exact:true}).click();
 await expect(page.getByLabel("Compile tag: Audience",{exact:true})).toHaveValue("teacher");
 await expect(page.getByLabel("Editing file path")).toContainText("teacher/typography.tex");
 await page.getByRole("button",{name:"Save changes",exact:true}).click();
 await expect(page.locator(".save-status")).toHaveText("All changes saved");
 await page.reload();
 await expect(page.getByLabel("Compile tag: Audience",{exact:true})).toHaveValue("teacher");
 const data = await (await page.request.get('/api/workspace'+new URL(page.url()).search)).json();
 expect(data.templates[0].file_variants.typography.find((v:any)=>v.tags.includes('teacher')).source).toContain('setupbodyfont');
 expect(data.books[0].entries[0].sections).toHaveLength(2);
});
