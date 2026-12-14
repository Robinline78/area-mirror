package com.area.poc

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val session = Session(encryptedStorage(this))
        setContent { MaterialTheme { WorkflowScreen(onLogout = session::logout) } }
    }
}

// Écran « Mes workflows » : un workflow avec son interrupteur, et un bouton de déconnexion.
@Composable
fun WorkflowScreen(onLogout: () -> Unit) {
    var enabled by remember { mutableStateOf(true) }

    Column(Modifier.safeDrawingPadding().padding(16.dp)) {
        Text(
            "Mes workflows",
            style = MaterialTheme.typography.headlineSmall,
            modifier = Modifier.semantics { heading() },
        )

        // toggleable sur toute la ligne : TalkBack lit « Issue GitHub → Discord, interrupteur, activé ».
        // heightIn : sans lui, la ligne ne fait que 35 dp (trouvé par le test 2).
        Row(
            Modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp)
                .toggleable(value = enabled, role = Role.Switch, onValueChange = { enabled = it }),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Issue GitHub → Discord", Modifier.weight(1f))
            Switch(checked = enabled, onCheckedChange = null)
        }

        Button(onClick = onLogout) { Text("Se déconnecter") }
    }
}
