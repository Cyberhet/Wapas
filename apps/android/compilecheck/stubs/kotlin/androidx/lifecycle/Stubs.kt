// Compile-check stubs mirroring androidx.lifecycle signatures (real library comes from Google Maven).
package androidx.lifecycle

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.MainScope

open class ViewModel
open class AndroidViewModel(private val application: android.app.Application) : ViewModel() {
    @Suppress("UNCHECKED_CAST")
    open fun <T : android.app.Application> getApplication(): T = application as T
}
val ViewModel.viewModelScope: CoroutineScope get() = MainScope()
