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
                es: "¿Cuál es tu stack?",
                en: "What is your stack?",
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
    await expect(page.getByText("Respuesta directa")).toHaveCount(0);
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

  test("muestra las tres imágenes de proyectos en orden para la entrada proyectos", async ({
    page,
  }) => {
    await page.route("**/api/chat", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          requestId: "10000000-0000-4000-8000-000000000005",
          status: "answered",
          language: "es",
          answer:
            "Typefi es una aplicación de mecanografía en español con frases para pensar. Mide tu velocidad y precisión mientras un cielo reacciona a cada palabra.\nhttps://typefi.vercel.app/\n\nCine Leonelda es una demo independiente y no oficial de una plataforma de cine. Permite explorar películas y probar la reserva de asientos, sin cobros ni entradas reales.\nDEMO no oficial: https://cinema-platform-7k5.pages.dev/inicio\n\nCocodisk Disco Bar es una página web para un bar discoteca. Reúne la programación, fotos, reservas y ubicación.\nhttps://cocodisk-design.pages.dev/",
          usedEntryIds: ["proyectos"],
          sources: [],
          usedLlm: false,
        }),
      });
    });

    await page.goto("/");
    await page.locator("#portfolio-chat-input").fill("muéstrame tus proyectos");
    await page.getByRole("button", { name: "Enviar mensaje" }).click();

    const cards = page.getByRole("article");
    await expect(cards).toHaveCount(3);

    await expect(cards.nth(0)).toContainText("Typefi");
    await expect(cards.nth(0)).toContainText(
      "Typefi es una aplicación de mecanografía en español con frases para pensar. Mide tu velocidad y precisión mientras un cielo reacciona a cada palabra.",
    );
    await expect(cards.nth(1)).toContainText("Cine Leonelda");
    await expect(cards.nth(1)).toContainText(
      "Cine Leonelda es una demo independiente y no oficial de una plataforma de cine. Permite explorar películas y probar la reserva de asientos, sin cobros ni entradas reales.",
    );
    await expect(cards.nth(2)).toContainText("Cocodisk Disco Bar");
    await expect(cards.nth(2)).toContainText(
      "Cocodisk Disco Bar es una página web para un bar discoteca. Reúne la programación, fotos, reservas y ubicación.",
    );

    await expect(
      cards.nth(1).getByText("demo no oficial", { exact: true }),
    ).toHaveCount(0);
    await expect(
      cards.nth(2).getByText("prototipo", { exact: true }),
    ).toHaveCount(0);

    const expected = [
      {
        alt: "Captura de Typefi, aplicación de mecanografía en español",
        src: "/projects/typefi.webp",
        href: "https://typefi.vercel.app/",
        linkName: "Abrir Typefi",
        buttonName: "Ampliar captura de Typefi",
      },
      {
        alt: "Captura de Cine Leonelda, demo no oficial de una plataforma de cine",
        src: "/projects/cine-leonelda.webp",
        href: "https://cinema-platform-7k5.pages.dev/inicio",
        linkName: "Abrir Cine Leonelda",
        buttonName: "Ampliar captura de Cine Leonelda",
      },
      {
        alt: "Captura de Cocodisk Disco Bar, página web para un bar discoteca",
        src: "/projects/cocodisk.webp",
        href: "https://cocodisk-design.pages.dev/",
        linkName: "Abrir Cocodisk Disco Bar",
        buttonName: "Ampliar captura de Cocodisk Disco Bar",
      },
    ];

    for (const [index, item] of expected.entries()) {
      const card = cards.nth(index);
      const image = card.getByAltText(item.alt);
      await expect(image).toHaveAttribute("src", item.src);
      await expect(image).toHaveAttribute("loading", "lazy");
      await expect(image).toHaveAttribute("decoding", "async");

      const zoomButton = card.getByRole("button", { name: item.buttonName });
      await expect(zoomButton).toBeVisible();
      await expect(zoomButton).toHaveAttribute("aria-haspopup", "dialog");

      const textLink = card.getByRole("link", {
        name: item.linkName,
        exact: true,
      });
      await expect(textLink).toHaveAttribute("href", item.href);
      await expect(textLink).toHaveAttribute("target", "_blank");
      await expect(textLink).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  test("amplía la captura del proyecto al hacer clic y permite cerrarla", async ({
    page,
  }) => {
    await page.route("**/api/chat", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          requestId: "10000000-0000-4000-8000-000000000010",
          status: "answered",
          language: "es",
          answer:
            "Typefi es una aplicación de mecanografía en español con frases para pensar. Mide tu velocidad y precisión mientras un cielo reacciona a cada palabra.\nhttps://typefi.vercel.app/",
          usedEntryIds: ["proyecto-typefi"],
          sources: [],
          usedLlm: false,
        }),
      });
    });

    await page.goto("/");
    await page.locator("#portfolio-chat-input").fill("¿Qué es Typefi?");
    await page.getByRole("button", { name: "Enviar mensaje" }).click();

    const zoomButton = page.getByRole("button", {
      name: "Ampliar captura de Typefi",
    });
    await zoomButton.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Typefi" })).toBeVisible();
    const expandedImage = dialog.getByAltText(
      "Captura de Typefi, aplicación de mecanografía en español",
    );
    await expect(expandedImage).toHaveAttribute(
      "src",
      "/projects/typefi-full.webp",
    );
    await expect
      .poll(() =>
        expandedImage.evaluate((img) => (img as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThanOrEqual(1900);

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    await zoomButton.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: "Cerrar imagen ampliada" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("inserta la imagen del proyecto justo donde se menciona", async ({
    page,
  }) => {
    await page.route("**/api/chat", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          requestId: "10000000-0000-4000-8000-000000000009",
          status: "answered",
          language: "es",
          answer:
            "Mira este proyecto:\n\nTypefi es una aplicación de mecanografía en español con frases para pensar. Mide tu velocidad y precisión mientras un cielo reacciona a cada palabra.\nhttps://typefi.vercel.app/\n\nPuedes probarlo en línea.",
          usedEntryIds: ["proyecto-typefi"],
          sources: [],
          usedLlm: false,
        }),
      });
    });

    await page.goto("/");
    await page.locator("#portfolio-chat-input").fill("¿Qué es Typefi?");
    await page.getByRole("button", { name: "Enviar mensaje" }).click();

    const conversation = page.getByRole("region", {
      name: "Conversación del portafolio",
    });
    await expect(conversation.getByRole("article")).toHaveCount(1);
    await expect(conversation.getByRole("article")).toContainText("Typefi");

    const content = await conversation.innerText();
    expect(content.indexOf("Mira este proyecto:")).toBeGreaterThanOrEqual(0);
    expect(content.indexOf("Mira este proyecto:")).toBeLessThan(
      content.indexOf("Abrir Typefi"),
    );
    expect(content.indexOf("Abrir Typefi")).toBeLessThan(
      content.indexOf("Puedes probarlo en línea."),
    );
  });

  test("asigna la imagen a la entrada individual que responde", async ({
    page,
  }) => {
    await page.route("**/api/chat", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          requestId: "10000000-0000-4000-8000-000000000006",
          status: "answered",
          language: "es",
          answer:
            "Es una demo independiente y no oficial de una plataforma de cine, para explorar películas y probar la reserva de asientos.",
          usedEntryIds: ["proyecto-cine-leonelda"],
          sources: [],
          usedLlm: false,
        }),
      });
    });

    await page.goto("/");
    await page.locator("#portfolio-chat-input").fill("¿Qué es Cine Leonelda?");
    await page.getByRole("button", { name: "Enviar mensaje" }).click();

    const cards = page.getByRole("article");
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText("Cine Leonelda");
    await expect(
      cards
        .first()
        .getByAltText(
          "Captura de Cine Leonelda, demo no oficial de una plataforma de cine",
        ),
    ).toBeVisible();
    await expect(
      cards.first().getByText("demo no oficial", { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByAltText(
        "Captura de Typefi, aplicación de mecanografía en español",
      ),
    ).toHaveCount(0);
  });

  test("si una imagen falla, muestra solo el texto del proyecto", async ({
    page,
  }) => {
    await page.route("**/projects/typefi.webp", async (route) => {
      await route.fulfill({ status: 404, body: "" });
    });

    await page.route("**/api/chat", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          requestId: "10000000-0000-4000-8000-000000000007",
          status: "answered",
          language: "es",
          answer: "Typefi es una aplicación de mecanografía en español.",
          usedEntryIds: ["proyectos"],
          sources: [],
          usedLlm: false,
        }),
      });
    });

    await page.goto("/");
    await page.locator("#portfolio-chat-input").fill("muéstrame tus proyectos");
    await page.getByRole("button", { name: "Enviar mensaje" }).click();

    const cards = page.getByRole("article");
    await expect(cards).toHaveCount(1);

    const typefiCard = cards.first();
    await expect(
      typefiCard.getByText(
        "Typefi es una aplicación de mecanografía en español con frases para pensar. Mide tu velocidad y precisión mientras un cielo reacciona a cada palabra.",
      ),
    ).toBeVisible();
    await expect(
      typefiCard.getByRole("link", { name: "Abrir Typefi", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByAltText(
        "Captura de Typefi, aplicación de mecanografía en español",
      ),
    ).toHaveCount(0);
  });

  test("no muestra imágenes para respuestas que no son de proyectos", async ({
    page,
  }) => {
    await page.route("**/api/chat/chip", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          requestId: "10000000-0000-4000-8000-000000000008",
          status: "chip_direct",
          language: "es",
          answer: "Juan David es desarrollador full stack.",
          usedEntryIds: ["cuentame-de-ti"],
          sources: [],
          usedLlm: false,
        }),
      });
    });

    await page.goto("/");
    await page.getByRole("button", { name: "¿Quién es Juan David?" }).click();

    await expect(
      page.getByText("Juan David es desarrollador full stack."),
    ).toBeVisible();
    await expect(page.getByRole("article")).toHaveCount(0);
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
      page.getByRole("button", { name: "¿Cuál es tu stack?" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Háblame de tus proyectos" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "¿Cuál es tu disponibilidad?" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "¿Quién es Juan David?" }).click();
    await expect(page.getByText("Respuesta de prueba.")).toBeVisible();
  });
});
