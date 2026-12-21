import { expect, test } from "@playwright/test";

test.describe("Portfolio Chat E2E (con API simulada, 0 gasto de cuota)", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/profile", async (route) => {
      await route.fulfill({
        json: {
          fullName: "Perfil de Prueba",
          role: "Desarrollador Full Stack",
          location: "",
          workMode: "Remoto",
          availability: {
            labelEs: "Disponible desde el 29 de enero de 2027",
            labelEn: "Available from January 29, 2027",
            expired: false,
            validUntil: "2027-01-29",
          },
          links: { github: "", linkedin: "", cv: "", repository: "" },
          updatedAt: "2026-12-18",
        },
      });
    });

    await page.route("**/api/chips", async (route) => {
      await route.fulfill({
        json: {
          chips: [
            {
              entryId: "stack-backend",
              label: { es: "Stack backend", en: "Backend stack" },
            },
          ],
        },
      });
    });

    await page.route("**/api/chat/chip", async (route) => {
      await route.fulfill({
        json: {
          requestId: "10000000-0000-4000-8000-000000000001",
          status: "chip_direct",
          language: "es",
          answer: "Trabajo con Express, Fastify y Spring Boot.",
          usedEntryIds: ["stack-backend"],
          sources: [
            { id: "stack-backend", level: "dominio", updatedAt: "2026-12-18" },
          ],
          usedLlm: false,
        },
      });
    });

    await page.route("**/api/chat", async (route) => {
      await route.fulfill({
        json: {
          requestId: "10000000-0000-4000-8000-000000000002",
          status: "degraded",
          language: "es",
          answer: "Respuesta desde respaldo local.",
          usedEntryIds: ["stack-backend"],
          sources: [
            { id: "stack-backend", level: "dominio", updatedAt: "2026-12-18" },
          ],
          usedLlm: false,
          note: "Límite temporal alcanzado.",
        },
      });
    });
  });

  test("muestra cabecera, aviso de privacidad, chip directo y modo respaldo", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(
      page.getByText("Disponible desde el 29 de enero de 2027"),
    ).toBeVisible();
    await expect(page.getByText(/no envíes datos privados/i)).toBeVisible();

    await page.getByRole("button", { name: "Stack backend" }).click();
    await expect(
      page.getByText("Trabajo con Express, Fastify y Spring Boot."),
    ).toBeVisible();
    await expect(page.getByText("Respuesta directa (JSON)")).toBeVisible();

    await page.getByRole("textbox").fill("¿Qué tecnologías usas?");
    await page.getByRole("button", { name: "Enviar" }).click();
    await expect(page.getByText("Modo respaldo")).toBeVisible();
  });
});
