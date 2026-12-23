import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

/** Runs the game without PHP. From the game folder:  java java/GameServer.java  (add "lan" to play from a phone). */
public class GameServer {
    static final Path ROOT = Path.of("").toAbsolutePath();
    static final Path SAVE = ROOT.resolve("saves/slot_v2.json");
    static final Map<String, String> TYPES = Map.of("html", "text/html; charset=utf-8", "css", "text/css", "js", "text/javascript", "png", "image/png");

    public static void main(String[] args) throws IOException {
        boolean lan = args.length > 0 && args[0].equals("lan");
        HttpServer server = HttpServer.create(new InetSocketAddress(lan ? "0.0.0.0" : "127.0.0.1", 8080), 0);
        server.createContext("/", GameServer::handle);
        server.start();
        System.out.println("WRATH is running at http://localhost:8080");
    }

    static void handle(HttpExchange x) throws IOException {
        String path = x.getRequestURI().getPath();
        if (path.equals("/api/save.php") && x.getRequestMethod().equals("POST")) {
            byte[] body = x.getRequestBody().readNBytes(1_000_000);
            Files.createDirectories(SAVE.getParent());
            Files.write(SAVE, body);
            send(x, 200, "application/json", "{\"status\":\"ok\"}".getBytes(StandardCharsets.UTF_8));
            return;
        }
        if (path.equals("/api/load.php")) {
            if (Files.exists(SAVE)) send(x, 200, "application/json", Files.readAllBytes(SAVE));
            else send(x, 404, "application/json", "{}".getBytes(StandardCharsets.UTF_8));
            return;
        }
        Path file = ROOT.resolve(path.equals("/") || path.equals("/index.php") ? "index.html" : path.substring(1)).normalize();
        String name = file.getFileName().toString();
        String type = TYPES.get(name.substring(name.lastIndexOf('.') + 1));
        // only game files are served: inside the folder and of a known kind
        if (!file.startsWith(ROOT) || type == null || !Files.isRegularFile(file)) {
            send(x, 404, "text/plain", "Not found".getBytes(StandardCharsets.UTF_8));
            return;
        }
        send(x, 200, type, Files.readAllBytes(file));
    }

    static void send(HttpExchange x, int code, String type, byte[] body) throws IOException {
        x.getResponseHeaders().set("Content-Type", type);
        x.sendResponseHeaders(code, body.length);
        try (var out = x.getResponseBody()) { out.write(body); }
    }
}
