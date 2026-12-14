// mêmes tests pour les 3 PoC, dans un vrai Chromium
import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { gzipSync } from 'node:zlib'

const NODES = [
  'trigger · Gmail : nouveau mail',
  'Le sujet contient « facture » ?',
  'node_1 · Drive : enregistrer la pièce jointe',
  'node_2 · Sheets : ajouter une ligne',
  'node_3 · Discord : envoyer un message',
  'node_4 · Calendar : créer un rappel',
  'node_5 · Discord : envoyer un message',
]

// texte dans le HTML (React, Blazor) ou dans l'arbre d'accessibilité (Flutter)
const see = (page, text) =>
  page.getByText(text, { exact: true }).or(page.getByLabel(text, { exact: true })).first()

async function writeMessage(page, value) {
  await page.getByLabel('Message envoyé par node_3').click()
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.type(value)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(see(page, 'PoC frontend')).toBeVisible()
})

test('1. Le workflow s\'affiche avec ses deux branches', async ({ page }) => {
  for (const label of NODES) await expect(see(page, label)).toBeVisible()
  await expect(see(page, 'oui')).toBeVisible()
  await expect(see(page, 'non')).toBeVisible()
})

test('2. Les key paths sont vérifiés', async ({ page }) => {
  await writeMessage(page, '{{ trigger.subject }}')
  await expect(see(page, 'Toutes les références sont valides.')).toBeVisible()

  await writeMessage(page, '{{ trigger.password }}')
  await expect(see(page, 'Refusé : trigger.password')).toBeVisible()

  await writeMessage(page, '{{ node_4.event_id }}')
  await expect(see(page, 'Refusé : node_4.event_id')).toBeVisible()
})

test('3. Le HTML piégé du sujet reste du texte', async ({ page }) => {
  let alertOpened = false
  page.on('dialog', (dialog) => { alertOpened = true; dialog.dismiss() })

  await writeMessage(page, '{{ trigger.subject }}')
  await expect(see(page, 'Aperçu : Facture <img src=x onerror=alert(1)>')).toBeVisible()
  await page.waitForTimeout(1000)

  expect(alertOpened).toBe(false)
  await expect(page.locator('img[src="x"]')).toHaveCount(0)
})

test('4. Audit axe (WCAG A et AA)', async ({ page }) => {
  const { violations, incomplete } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()

  // ce qu'axe n'arrive pas à vérifier seul (ex : couleurs dans un canvas)
  const unchecked = incomplete.reduce((sum, rule) => sum + rule.nodes.length, 0)
  console.log(`Éléments qu'axe n'a pas pu vérifier (à faire à la main) : ${unchecked}`)
  console.log(`Violations : ${violations.length}`)
  for (const v of violations) console.log(`  - ${v.id} (${v.impact}, ${v.nodes.length} élément(s)) : ${v.help}`)
  expect(violations.length, 'nombre de violations').toBe(0)
})

// mesure seulement, ne peut pas échouer
test('5. Poids de la page', async ({ browser, baseURL }) => {
  const page = await browser.newPage()
  const sizes = []
  page.on('response', (response) => {
    sizes.push(response.body().then((body) => gzipSync(body).length, () => 0))
  })

  await page.goto(baseURL)
  await expect(see(page, 'PoC frontend')).toBeVisible()
  await page.waitForLoadState('networkidle')
  // on attend que tous les fichiers soient arrivés avant d'additionner
  const gzip = (await Promise.all(sizes)).reduce((a, b) => a + b, 0)
  console.log(`Poids compressé (gzip) : ${(gzip / 1024).toFixed(1)} Ko`)
})
