import { expect, test } from "@playwright/test";

test.describe("Portafolio interactivo (@portfolio-chat/web)", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/profile", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          fullName: "Juan David Zambrano Becerra",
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
        }),
      });
    });

    await page.route("**/api/chips", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          chips: [
            {
              entryId: "about",
              label: {
                es: "¿Quién es Juan David?",
                en: "Who is Juan David?",
              },
            },
            {
              entryId: "stack",
              label: {
                es: "¿Cuál es su stack?",
                en: "What is his stack?",
              },
            },
          ],
        }),
      });
    });
  });

  test("renderiza cabecera, chips y modal Cómo funciona en español", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "Juan David Zambrano Becerra" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "¿Quién es Juan David?" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Cómo funciona este chat" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("envía pregunta sugerida (POST /api/chat/chip) y permite feedback", async ({
    page,
  }) => {
    await page.route("**/api/chat/chip", async (route) => {
      const payload = route.request().postDataJSON();
      expect(payload).toEqual({ entryId: "about", language: "es" });
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          requestId: "10000000-0000-4000-8000-000000000001",
          status: "chip_direct",
          language: "es",
          answer: "Juan David Zambrano Becerra es Desarrollador Full Stack.",
          usedEntryIds: ["about"],
          sources: [],
          usedLlm: false,
        }),
      });
    });

    await page.route("**/api/chat/feedback", async (route) => {
      const payload = route.request().postDataJSON();
      expect(payload).toEqual({
        requestId: "10000000-0000-4000-8000-000000000001",
        helpful: true,
      });
      await route.fulfill({ status: 204 });
    });

    await page.goto("/");
    await page.getByRole("button", { name: "¿Quién es Juan David?" }).click();

    await expect(
      page.getByText(
        "Juan David Zambrano Becerra es Desarrollador Full Stack.",
      ),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Marcar respuesta como útil" })
      .click();
    await expect(page.getByText("Gracias por tu valoración")).toBeVisible();
  });

  test("registra automáticamente preguntas con estado no_answer en /api/chat/unanswered", async ({
    page,
  }) => {
    let unansweredBody: Record<string, unknown> | null = null;

    await page.route("**/api/chat", async (route) => {
      const payload = route.request().postDataJSON();
      expect(payload.language).toBe("es");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          requestId: "10000000-0000-4000-8000-000000000002",
          status: "no_answer",
          language: "es",
          answer: "No se encontró información verificada.",
          usedEntryIds: [],
          sources: [],
          usedLlm: false,
        }),
      });
    });

    await page.route("**/api/chat/unanswered", async (route) => {
      unansweredBody = route.request().postDataJSON();
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: "{}",
      });
    });

    await page.goto("/");
    const input = page.locator("#portfolio-chat-input");
    await input.fill("¿Tiene certificaciones en Kubernetes?");
    await page.getByRole("button", { name: "Enviar mensaje" }).click();

    await expect(
      page.getByText("Pregunta registrada para revisión."),
    ).toBeVisible();
    expect(unansweredBody).toMatchObject({
      question: "¿Tiene certificaciones en Kubernetes?",
      requestId: "10000000-0000-4000-8000-000000000002",
      language: "es",
    });
  });

  test("renderiza URLs como enlaces seguros y escapa HTML en respuestas", async ({
    page,
  }) => {
    await page.route("**/api/chat", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          requestId: "10000000-0000-4000-8000-000000000004",
          status: "answered",
          language: "es",
          answer:
            'Mira https://typefi.vercel.app/. También <script>window.__xss = true</script> y <a href="javascript:alert(1)">mal</a>.',
          usedEntryIds: ["proyectos"],
          sources: [],
          usedLlm: false,
        }),
      });
    });

    await page.goto("/");
    await page.locator("#portfolio-chat-input").fill("muéstrame tus proyectos");
    await page.getByRole("button", { name: "Enviar mensaje" }).click();

    const link = page.getByRole("link", { name: "https://typefi.vercel.app/" });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", "https://typefi.vercel.app/");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");

    await expect(
      page.getByText("<script>window.__xss = true</script>", { exact: false }),
    ).toBeVisible();
    await expect(
      page.getByText('<a href="javascript:alert(1)">mal</a>', { exact: false }),
    ).toBeVisible();
    await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0);
    expect(
      await page.evaluate(
        () => (window as unknown as Record<string, unknown>).__xss,
      ),
    ).toBeUndefined();
  });

  test("muestra preguntas sugeridas de respaldo cuando la API no devuelve chips", async ({
    page,
  }) => {
    await page.route("**/api/chips", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ chips: [] }),
      });
    });

    await page.route("**/api/chat/chip", async (route) => {
      expect(route.request().postDataJSON()).toEqual({
        entryId: "cuentame-de-ti",
        language: "es",
      });
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          requestId: "10000000-0000-4000-8000-000000000003",
          status: "chip_direct",
          language: "es",
          answer: "Respuesta de prueba.",
          usedEntryIds: ["cuentame-de-ti"],
          sources: [],
          usedLlm: false,
        }),
      });
    });

    await page.goto("/");

    await expect(
      page.getByRole("button", { name: "¿Quién es Juan David?" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "¿Cuál es su stack?" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Háblame de sus proyectos" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "¿Cuál es su disponibilidad?" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "¿Quién es Juan David?" }).click();
    await expect(page.getByText("Respuesta de prueba.")).toBeVisible();
  });
});
