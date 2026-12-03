package app.niskaram;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NiskaramNativePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        PushService.rememberAction(this, getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        PushService.rememberAction(this, intent);
        NiskaramNativePlugin.pushActionReady();
    }
}
