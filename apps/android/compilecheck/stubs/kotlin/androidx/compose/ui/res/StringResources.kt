package androidx.compose.ui.res

import androidx.compose.runtime.Composable

@Composable fun stringResource(id: Int): String = id.toString()
@Composable fun stringResource(id: Int, vararg formatArgs: Any): String = id.toString() + formatArgs.size
