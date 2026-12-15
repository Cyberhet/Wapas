package androidx.activity.result.contract

abstract class ActivityResultContract<I, O>
object ActivityResultContracts {
    class StartActivityForResult : ActivityResultContract<android.content.Intent, androidx.activity.result.ActivityResult>()
    class RequestPermission : ActivityResultContract<String, Boolean>()
}
