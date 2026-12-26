// Makes scrambles.ts with TNoodle, the official WCA scramble program (get its jar from worldcubeassociation.org).
// From the project folder: java -cp TNoodle-WCA-1.3.1.jar tools/Scrambles.java 10000
import java.nio.file.*;
import java.util.concurrent.*;
import org.worldcubeassociation.tnoodle.puzzle.ThreeByThreeCubePuzzle;

public class Scrambles {
  public static void main(String[] args) throws Exception {
    int n = Integer.parseInt(args[0]);
    var made = ConcurrentHashMap.<String>newKeySet();
    var pool = Executors.newFixedThreadPool(4);
    for (int i = 0; i < 4; i++) pool.submit(() -> {
      var cube = new ThreeByThreeCubePuzzle();
      while (made.size() < n) made.add(cube.generateScramble());
    });
    pool.shutdown();
    pool.awaitTermination(1, TimeUnit.DAYS);
    Files.writeString(Path.of("scrambles.ts"), "// Made by tools/Scrambles.java with TNoodle-WCA 1.3.1. Do not edit.\n"
        + "export const SCRAMBLES = `" + String.join("\n", made.stream().limit(n).toList()) + "`.split('\\n');\n");
  }
}
