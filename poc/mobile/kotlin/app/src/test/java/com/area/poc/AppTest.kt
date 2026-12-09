// Les trois tests de la PoC, écrits avec JUnit, Robolectric et les outils de test de Compose.
// Ils tournent sur un PC, sans téléphone : Robolectric simule Android en mémoire.
package com.area.poc

import android.content.Context
import androidx.compose.ui.test.assertHeightIsAtLeast
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isToggleable
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment

@RunWith(RobolectricTestRunner::class)
class AppTest {
    @get:Rule
    val ecran = createComposeRule()

    @Test
    fun `1 - L'interrupteur a un nom lu par TalkBack et change d'état`() {
        ecran.setContent { WorkflowScreen(onLogout = {}) }

        // On cherche l'interrupteur comme TalkBack le décrit : un élément « basculable » nommé d'après le workflow.
        val interrupteur = ecran.onNode(hasText("Issue GitHub → Discord") and isToggleable())
        interrupteur.assertIsOn()

        interrupteur.performClick() // l'utilisateur le désactive
        interrupteur.assertIsOff()
    }

    @Test
    fun `2 - Tout ce qui se touche fait au moins 48 dp`() {
        ecran.setContent { WorkflowScreen(onLogout = {}) }

        // Compose calcule la mise en page : on mesure la vraie taille à l'écran.
        ecran.onNode(isToggleable()).assertHeightIsAtLeast(48.dp)
        ecran.onNodeWithText("Se déconnecter").assertHeightIsAtLeast(48.dp)
    }

    @Test
    fun `3 - Le token est rangé dans le stockage chiffré, puis effacé à la déconnexion`() {
        // Robolectric ne simule pas le Keystore Android : on passe un stockage non chiffré.
        // Dans la vraie app, MainActivity passe EncryptedSharedPreferences.
        val stockage = RuntimeEnvironment.getApplication().getSharedPreferences("test", Context.MODE_PRIVATE)
        val session = Session(stockage)

        session.login("token-123")
        assertEquals("token-123", stockage.getString("token", null))

        ecran.setContent { WorkflowScreen(onLogout = session::logout) }
        ecran.onNodeWithText("Se déconnecter").performClick()

        assertNull(stockage.getString("token", null))
    }
}
