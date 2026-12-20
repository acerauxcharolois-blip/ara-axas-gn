package com.axus.ara

import android.content.Intent
import android.provider.Settings
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
private fun Label(t: String, modifier: Modifier = Modifier, align: TextAlign = TextAlign.Start) {
    Text(t, modifier, color = C.dim, fontSize = 11.sp, letterSpacing = 1.2.sp, textAlign = align, fontWeight = FontWeight.Medium)
}

@Composable
private fun Divider() { Box(Modifier.fillMaxWidth().height(1.dp).background(C.line)) }

// ───────────────────────── Onglet 1 : tableau de bord ─────────────────────────
@Composable
fun DashboardScreen() {
    val spaces = Store.spaces
    val total = spaces.sumOf { it.gained }
    val tasks = spaces.sumOf { it.tasks }
    val actifs = spaces.count { it.active }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp)) {
        Spacer(Modifier.height(24.dp))
        Label("ARA")
        Text("Tableau de bord", color = C.text, fontSize = 30.sp, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(20.dp))

        Panel {
            Label("GAINS AUJOURD'HUI")
            Spacer(Modifier.height(6.dp))
            Text(money(total), color = C.green, fontSize = 40.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(16.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Column { Label("TÂCHES"); Text("$tasks", color = C.text, fontSize = 20.sp, fontWeight = FontWeight.SemiBold) }
                Column { Label("ACTIFS"); Text("$actifs / $MAX_PARALLEL", color = C.text, fontSize = 20.sp, fontWeight = FontWeight.SemiBold) }
                Column { Label("ESPACES"); Text("${spaces.size} / $MAX_SPACES", color = C.text, fontSize = 20.sp, fontWeight = FontWeight.SemiBold) }
            }
        }

        Spacer(Modifier.height(24.dp))
        Panel {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Label("ESPACE", Modifier.weight(1f))
                Label("IG", Modifier.width(30.dp), TextAlign.Center)
                Label("PR", Modifier.width(30.dp), TextAlign.Center)
                Label("TÂCHES", Modifier.width(58.dp), TextAlign.End)
                Label("GAINS", Modifier.width(78.dp), TextAlign.End)
            }
            Spacer(Modifier.height(12.dp))
            Divider()
            if (spaces.isEmpty()) {
                Spacer(Modifier.height(16.dp))
                Text("Aucun espace. Ajoute-en un dans l'onglet Espaces.", color = C.dim, fontSize = 14.sp)
            }
            spaces.forEach { s ->
                Row(Modifier.fillMaxWidth().padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(s.name, color = C.text, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(
                            if (s.active) s.step else if (s.running) "En file d'attente" else "Arrêté",
                            color = C.dim, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis
                        )
                    }
                    Box(Modifier.width(30.dp), contentAlignment = Alignment.Center) { Dot(s.igOk) }
                    Box(Modifier.width(30.dp), contentAlignment = Alignment.Center) {
                        Dot(if (s.prOk) true else if (s.active) false else null)
                    }
                    Text("${s.tasks}", Modifier.width(58.dp), color = C.text, fontSize = 15.sp, textAlign = TextAlign.End)
                    Text(
                        money(s.gained), Modifier.width(78.dp),
                        color = if (s.gained > 0) C.green else C.dim, fontSize = 14.sp, textAlign = TextAlign.End, maxLines = 1
                    )
                }
                Divider()
            }
            Spacer(Modifier.height(12.dp))
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text("Total", Modifier.weight(1f), color = C.text, fontSize = 15.sp, fontWeight = FontWeight.Bold)
                Text("$tasks", Modifier.width(58.dp), color = C.text, fontSize = 15.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.End)
                Text(money(total), Modifier.width(78.dp), color = C.green, fontSize = 14.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.End, maxLines = 1)
            }
        }
        Spacer(Modifier.height(24.dp))
    }
}

// ───────────────────────── Onglet 2 : espaces ─────────────────────────
@Composable
fun SpacesScreen(open: (Overlay) -> Unit) {
    val ctx = LocalContext.current
    var adding by remember { mutableStateOf(false) }
    var renaming by remember { mutableStateOf<SpaceState?>(null) }
    var deleting by remember { mutableStateOf<SpaceState?>(null) }
    val multi = remember { Browser.multi() }
    val full = Store.spaces.size >= MAX_SPACES

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp)) {
        Spacer(Modifier.height(24.dp))
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Label("${Store.spaces.size} / $MAX_SPACES")
                Text("Espaces", color = C.text, fontSize = 30.sp, fontWeight = FontWeight.Bold)
            }
            Pill("+ Ajouter", filled = true, enabled = !full) { adding = true }
        }
        Spacer(Modifier.height(20.dp))

        if (!multi) {
            Panel {
                Text("Ton WebView ne gère pas les profils séparés : les comptes seraient partagés entre espaces. Mets à jour « Android System WebView » dans le Play Store.", color = C.amber, fontSize = 13.sp)
            }
            Spacer(Modifier.height(12.dp))
        }

        Store.spaces.forEach { s ->
            Panel {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(s.name, color = C.text, fontSize = 19.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(
                            if (s.active) s.step else if (s.running) "En file d'attente" else "Arrêté",
                            color = C.dim, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis
                        )
                    }
                    Dot(if (s.active) true else if (s.running) null else false)
                }
                Spacer(Modifier.height(14.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Pill(if (s.igOk) "Instagram ✓" else "Instagram", Modifier.weight(1f)) { open(Overlay(s, "ig")) }
                    Pill(if (s.prOk) "PR.social ✓" else "PR.social", Modifier.weight(1f)) { open(Overlay(s, "pr")) }
                }
                Spacer(Modifier.height(10.dp))
                Pill(if (s.running) "Arrêter" else "Démarrer", Modifier.fillMaxWidth(), filled = !s.running) {
                    if (s.running) Engine.stop(s)
                    else if (!s.igOk) Toast.makeText(ctx, "Connecte d'abord Instagram", Toast.LENGTH_SHORT).show()
                    else Engine.request(s)
                }
                Spacer(Modifier.height(12.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(22.dp)) {
                    if (s.active) Text("Voir", color = C.text, fontSize = 13.sp, modifier = Modifier.clickable { open(Overlay(s, "live")) })
                    Text("Renommer", color = C.dim, fontSize = 13.sp, modifier = Modifier.clickable { renaming = s })
                    Text("Supprimer", color = C.red, fontSize = 13.sp, modifier = Modifier.clickable { deleting = s })
                }
            }
            Spacer(Modifier.height(12.dp))
        }

        Panel {
            Text("Pour que ça continue écran éteint, autorise ARA à ne pas être économisé par la batterie.", color = C.dim, fontSize = 13.sp)
            Spacer(Modifier.height(12.dp))
            Pill("Autoriser en arrière-plan", Modifier.fillMaxWidth()) {
                ctx.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
        }
        Spacer(Modifier.height(24.dp))
    }

    if (adding) NameDialog("Nouvel espace", "Espace ${Store.spaces.size + 1}", { Store.add(it); adding = false }, { adding = false })
    renaming?.let { s -> NameDialog("Renommer", s.name, { s.name = it; Store.save(); renaming = null }, { renaming = null }) }
    deleting?.let { s ->
        AlertDialog(
            onDismissRequest = { deleting = null },
            containerColor = C.surface2,
            title = { Text("Supprimer « ${s.name} » ?", color = C.text) },
            text = { Text("Les comptes connectés dans cet espace seront effacés.", color = C.dim) },
            confirmButton = { TextButton(onClick = { Engine.remove(s); deleting = null }) { Text("Supprimer", color = C.red) } },
            dismissButton = { TextButton(onClick = { deleting = null }) { Text("Annuler", color = C.dim) } }
        )
    }
}

@Composable
private fun NameDialog(title: String, initial: String, onOk: (String) -> Unit, onDismiss: () -> Unit) {
    var v by remember { mutableStateOf(initial) }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = C.surface2,
        title = { Text(title, color = C.text) },
        text = { OutlinedTextField(value = v, onValueChange = { v = it.take(24) }, singleLine = true) },
        confirmButton = { TextButton(onClick = { if (v.isNotBlank()) onOk(v.trim()) }) { Text("OK", color = C.text) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Annuler", color = C.dim) } }
    )
}
